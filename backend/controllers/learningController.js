import crypto from "node:crypto";
import mongoose from "mongoose";
import Syllabus from "../models/Syllabus.js";
import ModuleProgress from "../models/ModuleProgress.js";
import ReadingSession from "../models/ReadingSession.js";
import Subject from "../models/Subject.js";
import User from "../models/User.js";
import { createNotification } from "./notificationController.js";
import {
  deleteLearningPdfAsset,
  getLearningPdfFile,
  uploadLearningPdfAsset,
} from "../services/learningPdfStorage.js";

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(String(id || ""));

// Server caps each active heartbeat credit to prevent artificial speedups or idle sleep inflation.
const HEARTBEAT_MAX_CREDIT_SECONDS = 25;
const VALID_SESSION_END_REASONS = new Set(["paused", "completed", "idle_timeout"]);

export const formatDurationHMS = (rawSeconds) => {
  const total = Math.max(0, Math.floor(Number(rawSeconds) || 0));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hrs, mins, secs].map((val) => String(val).padStart(2, "0")).join(":");
};

const collectUniqueIds = (...candidates) => {
  const unique = new Set();
  for (const item of candidates.flat(Infinity)) {
    if (!item) continue;
    const rawId = item._id || item;
    if (isValidObjectId(rawId)) {
      unique.add(String(rawId));
    }
  }
  return Array.from(unique);
};

const dispatchNotificationsSafely = async (payloads = []) => {
  const validPayloads = payloads.filter(
    (entry) => entry && entry.recipient && entry.title && entry.message
  );
  if (validPayloads.length === 0) return;

  const results = await Promise.allSettled(
    validPayloads.map((entry) => createNotification(entry))
  );

  for (const result of results) {
    if (result.status === "rejected") {
      console.error("Notification dispatch warning:", result.reason?.message || result.reason);
    }
  }
};

const resolveInstructorRecipients = async (syllabus, excludeUserId = null) => {
  const excludeStr = excludeUserId ? String(excludeUserId) : "";
  let candidateIds = collectUniqueIds(
    syllabus?.facultyId,
    syllabus?.subjectId?.facultyId,
    syllabus?.createdBy
  ).filter((id) => id !== excludeStr);

  if (candidateIds.length === 0) {
    const admins = await User.find({ role: "admin" }).select("_id").lean();
    candidateIds = admins
      .map((u) => String(u._id))
      .filter((id) => id !== excludeStr);
  }

  if (candidateIds.length === 0) return [];
  const users = await User.find({ _id: { $in: candidateIds } })
    .select("_id role")
    .lean();

  return users.map((u) => ({
    _id: String(u._id),
    role: String(u.role || "faculty").toLowerCase(),
  }));
};

const sortModulesOrdered = (modules = []) =>
  [...modules].sort((a, b) => {
    const orderDiff = (Number(a.order) || 0) - (Number(b.order) || 0);
    if (orderDiff !== 0) return orderDiff;
    return String(a._id).localeCompare(String(b._id));
  });

const normalizeModuleOrders = (modules = []) => {
  const ordered = sortModulesOrdered(modules);
  ordered.forEach((mod, idx) => {
    mod.order = idx + 1;
  });
};

const canManageSyllabus = async (reqUser, syllabus, subjectDoc = null) => {
  if (!reqUser || !syllabus) return false;
  if (reqUser.role === "admin") return true;
  if (reqUser.role !== "faculty") return false;

  if (String(syllabus.facultyId || "") === String(reqUser._id)) {
    return true;
  }

  const subject =
    subjectDoc || (await Subject.findById(syllabus.subjectId).select("facultyId"));
  return Boolean(subject && String(subject.facultyId || "") === String(reqUser._id));
};

const isStudentAssigned = (studentId, syllabus) =>
  Array.isArray(syllabus?.assignedStudents) &&
  syllabus.assignedStudents.some((id) => String(id) === String(studentId));

const validateStudentIds = async (rawIds) => {
  const ids = Array.isArray(rawIds)
    ? [...new Set(rawIds.map((item) => String(item || "").trim()).filter(Boolean))]
    : [];

  if (ids.some((id) => !isValidObjectId(id))) {
    return { error: "One or more selected student IDs are invalid." };
  }

  if (ids.length === 0) {
    return { ids: [] };
  }

  const count = await User.countDocuments({
    _id: { $in: ids },
    role: "student",
  });
  if (count !== ids.length) {
    return { error: "One or more selected students were not found." };
  }

  return { ids };
};

const parseMinReadingMinutes = (value) => {
  if (value === undefined || value === null || value === "") return 0;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 600) {
    return null;
  }
  return Math.round(parsed * 100) / 100;
};

/**
 * Closes any leftover active reading session for the same student before starting a new one
 * so multiple open tabs cannot double-count active reading seconds.
 */
const closeActiveSessionsForStudent = async (
  studentId,
  reason = "paused",
  excludeToken = null
) => {
  const filter = {
    studentId,
    sessionStatus: "active",
  };
  if (excludeToken) {
    filter.sessionToken = { $ne: excludeToken };
  }

  const activeSessions = await ReadingSession.find(filter);
  if (activeSessions.length === 0) return;

  const endStatus = VALID_SESSION_END_REASONS.has(reason) ? reason : "paused";

  await Promise.all(
    activeSessions.map(async (session) => {
      session.sessionStatus = endStatus;
      session.endedAt = session.lastHeartbeatAt || new Date();
      await session.save();
    })
  );
};

/**
 * Rebuilds cumulative active seconds & page tracking per module & material
 * strictly from backend-validated ReadingSession documents.
 */
const aggregateStudentSyllabusSessions = (sessions = []) => {
  const moduleSeconds = new Map();
  const materialStats = new Map();

  for (const session of sessions) {
    const modKey = String(session.moduleId);
    const matKey = String(session.materialId);
    const secs = Math.max(0, Number(session.activeDurationSeconds) || 0);

    moduleSeconds.set(modKey, (moduleSeconds.get(modKey) || 0) + secs);

    const existing = materialStats.get(matKey) || {
      activeReadingSeconds: 0,
      lastViewedPage: 1,
      pagesViewedSet: new Set(),
      lastReadAt: null,
      openedAt: null,
    };

    existing.activeReadingSeconds += secs;
    for (const p of session.pagesViewed || []) {
      const pageNum = Number(p);
      if (Number.isInteger(pageNum) && pageNum >= 1) {
        existing.pagesViewedSet.add(pageNum);
      }
    }

    const sessionActivityAt = session.endedAt || session.lastHeartbeatAt || session.startedAt;
    if (
      sessionActivityAt &&
      (!existing.lastReadAt || new Date(sessionActivityAt) > new Date(existing.lastReadAt))
    ) {
      existing.lastReadAt = sessionActivityAt;
      existing.lastViewedPage = Math.max(1, Number(session.lastViewedPage) || 1);
    }

    if (
      session.startedAt &&
      (!existing.openedAt || new Date(session.startedAt) < new Date(existing.openedAt))
    ) {
      existing.openedAt = session.startedAt;
    }

    materialStats.set(matKey, existing);
  }

  return { moduleSeconds, materialStats };
};

const syncModuleProgressSnapshot = async ({
  studentId,
  syllabusId,
  moduleDoc,
  sessionsForModule,
}) => {
  const { moduleSeconds, materialStats } =
    aggregateStudentSyllabusSessions(sessionsForModule);

  const progress = await ModuleProgress.findOne({
    studentId,
    syllabusId,
    moduleId: moduleDoc._id,
  });

  if (!progress) return null;

  progress.activeReadingSeconds = moduleSeconds.get(String(moduleDoc._id)) || 0;
  progress.lastAccessedAt = new Date();

  const existingByMaterial = new Map(
    (progress.materialProgress || []).map((mp) => [String(mp.materialId), mp])
  );

  for (const material of moduleDoc.materials || []) {
    const matKey = String(material._id);
    const stats = materialStats.get(matKey);
    const prevMp = existingByMaterial.get(matKey);

    if (stats) {
      const mergedPages = Array.from(
        new Set([
          ...(prevMp?.pagesViewed || []),
          ...Array.from(stats.pagesViewedSet),
        ])
      ).sort((a, b) => a - b);

      existingByMaterial.set(matKey, {
        materialId: material._id,
        openedAt: prevMp?.openedAt || stats.openedAt || new Date(),
        lastReadAt: stats.lastReadAt || prevMp?.lastReadAt || new Date(),
        lastViewedPage: stats.lastViewedPage || prevMp?.lastViewedPage || 1,
        pagesViewed: mergedPages,
        totalPages: Number(material.pageCount) || prevMp?.totalPages || 0,
        activeReadingSeconds: stats.activeReadingSeconds,
      });
    }
  }

  progress.materialProgress = Array.from(existingByMaterial.values());
  await progress.save();
  return progress;
};

/**
 * Shapes a syllabus document with sequential unlock states, validated reading times,
 * minimum-duration readiness, and per-PDF resume pages for a specific student.
 */
const buildStudentSyllabusView = (syllabusDoc, progressDocs = [], sessions = []) => {
  const syllabus =
    typeof syllabusDoc.toObject === "function" ? syllabusDoc.toObject() : syllabusDoc;

  const progressByModule = new Map(
    progressDocs.map((p) => [String(p.moduleId), p])
  );
  const { moduleSeconds, materialStats } = aggregateStudentSyllabusSessions(sessions);

  const orderedModules = sortModulesOrdered(syllabus.modules || []);
  let prevCompleted = true;
  let totalCompletedModules = 0;
  let totalStartedModules = 0;
  let totalActiveReadingSeconds = 0;
  let latestReadingAt = null;
  let firstUnlockedModuleId = null;

  const shapedModules = orderedModules.map((mod, index) => {
    const modKey = String(mod._id);
    const prog = progressByModule.get(modKey);
    const isLocked = index > 0 && !prevCompleted;

    let computedStatus = "not_started";
    if (isLocked) {
      computedStatus = "locked";
    } else if (prog?.status === "completed") {
      computedStatus = "completed";
    } else if (prog?.status === "in_progress") {
      computedStatus = "in_progress";
    }

    if (computedStatus === "completed") {
      totalCompletedModules += 1;
    }
    if (computedStatus === "in_progress" || computedStatus === "completed") {
      totalStartedModules += 1;
    }

    if (!isLocked && computedStatus !== "completed" && !firstUnlockedModuleId) {
      firstUnlockedModuleId = modKey;
    }

    prevCompleted = prog?.status === "completed";

    const modActiveSeconds = moduleSeconds.get(modKey) || 0;
    totalActiveReadingSeconds += modActiveSeconds;

    if (
      prog?.lastAccessedAt &&
      (!latestReadingAt || new Date(prog.lastAccessedAt) > new Date(latestReadingAt))
    ) {
      latestReadingAt = prog.lastAccessedAt;
    }

    const modMinSeconds = Math.round((Number(mod.minReadingMinutes) || 0) * 60);
    const modRemainingSeconds = Math.max(0, modMinSeconds - modActiveSeconds);

    const mpByMatId = new Map(
      (prog?.materialProgress || []).map((mp) => [String(mp.materialId), mp])
    );

    const shapedMaterials = (mod.materials || []).map((mat) => {
      const matKey = String(mat._id);
      const stats = materialStats.get(matKey);
      const savedMp = mpByMatId.get(matKey);

      const matActiveSeconds = stats?.activeReadingSeconds || 0;
      const matMinSeconds = Math.round((Number(mat.minReadingMinutes) || 0) * 60);
      const matRemainingSeconds = Math.max(0, matMinSeconds - matActiveSeconds);

      const mergedPagesViewed = Array.from(
        new Set([
          ...(savedMp?.pagesViewed || []),
          ...(stats ? Array.from(stats.pagesViewedSet) : []),
        ])
      ).sort((a, b) => a - b);

      const lastReadAt = stats?.lastReadAt || savedMp?.lastReadAt || null;
      if (
        lastReadAt &&
        (!latestReadingAt || new Date(lastReadAt) > new Date(latestReadingAt))
      ) {
        latestReadingAt = lastReadAt;
      }

      return {
        _id: mat._id,
        title: mat.title,
        originalName: mat.originalName,
        fileSize: mat.fileSize,
        pageCount: Number(mat.pageCount) || 0,
        minReadingMinutes: Number(mat.minReadingMinutes) || 0,
        requiredSeconds: matMinSeconds,
        activeReadingSeconds: matActiveSeconds,
        activeReadingFormatted: formatDurationHMS(matActiveSeconds),
        remainingRequiredSeconds: matRemainingSeconds,
        lastViewedPage: stats?.lastViewedPage || savedMp?.lastViewedPage || 1,
        pagesViewed: mergedPagesViewed,
        pagesViewedCount: mergedPagesViewed.length,
        lastReadAt,
      };
    });

    const allMaterialsReady = shapedMaterials.every(
      (mat) => mat.remainingRequiredSeconds === 0
    );

    return {
      _id: mod._id,
      order: mod.order,
      title: mod.title,
      description: mod.description || "",
      minReadingMinutes: Number(mod.minReadingMinutes) || 0,
      requiredSeconds: modMinSeconds,
      status: computedStatus,
      isLocked,
      startedAt: prog?.startedAt || null,
      completedAt: prog?.completedAt || null,
      lastAccessedAt: prog?.lastAccessedAt || null,
      activeReadingSeconds: modActiveSeconds,
      activeReadingFormatted: formatDurationHMS(modActiveSeconds),
      remainingRequiredSeconds: modRemainingSeconds,
      materialsMetRequiredDuration: allMaterialsReady,
      canComplete:
        !isLocked &&
        computedStatus === "in_progress" &&
        modRemainingSeconds === 0 &&
        allMaterialsReady,
      materials: shapedMaterials,
    };
  });

  const totalModules = shapedModules.length;
  const fallbackFirstUnlocked = firstUnlockedModuleId || (shapedModules[0]?._id ? String(shapedModules[0]._id) : null);

  return {
    _id: syllabus._id,
    title: syllabus.title,
    description: syllabus.description || "",
    subjectId: syllabus.subjectId,
    facultyId: syllabus.facultyId,
    isPublished: syllabus.isPublished,
    createdAt: syllabus.createdAt,
    updatedAt: syllabus.updatedAt,
    modules: shapedModules,
    summary: {
      totalModules,
      completedModules: totalCompletedModules,
      startedModules: totalStartedModules,
      hasStarted: totalStartedModules > 0,
      allCompleted: totalModules > 0 && totalCompletedModules === totalModules,
      firstUnlockedModuleId: fallbackFirstUnlocked,
      totalActiveReadingSeconds,
      totalActiveReadingFormatted: formatDurationHMS(totalActiveReadingSeconds),
      lastReadingAt: latestReadingAt,
    },
  };
};

// =========================================================
// AUTHORING ENDPOINTS (FACULTY ASSIGNED SUBJECTS / ADMIN)
// =========================================================

export const createSyllabus = async (req, res) => {
  try {
    const {
      subjectId,
      title,
      description = "",
      assignedStudents = [],
      modules = [],
    } = req.body || {};

    if (!isValidObjectId(subjectId) || !String(title || "").trim()) {
      return res.status(400).json({
        message: "Valid subject and syllabus title are required.",
      });
    }

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      return res.status(404).json({ message: "Subject not found." });
    }

    if (
      req.user.role === "faculty" &&
      String(subject.facultyId || "") !== String(req.user._id)
    ) {
      return res.status(403).json({
        message: "You can create syllabi only for your assigned subjects.",
      });
    }

    const studentValidation = await validateStudentIds(assignedStudents);
    if (studentValidation.error) {
      return res.status(400).json({ message: studentValidation.error });
    }

    const cleanModules = [];
    if (Array.isArray(modules)) {
      for (let i = 0; i < modules.length; i += 1) {
        const mod = modules[i];
        const modTitle = String(mod?.title || "").trim();
        if (!modTitle) {
          return res.status(400).json({
            message: `Module ${i + 1}: title is required.`,
          });
        }
        const minMins = parseMinReadingMinutes(mod?.minReadingMinutes);
        if (minMins === null) {
          return res.status(400).json({
            message: `Module ${i + 1}: minimum reading time must be between 0 and 600 minutes.`,
          });
        }
        cleanModules.push({
          order: i + 1,
          title: modTitle,
          description: String(mod?.description || "").trim(),
          minReadingMinutes: minMins,
          materials: [],
        });
      }
    }

    const resolvedFacultyId =
      req.user.role === "faculty"
        ? req.user._id
        : subject.facultyId || null;

    const syllabus = await Syllabus.create({
      subjectId,
      facultyId: resolvedFacultyId,
      createdBy: req.user._id,
      title: String(title).trim(),
      description: String(description || "").trim(),
      assignedStudents: studentValidation.ids,
      modules: cleanModules,
      isPublished: true,
    });

    const notificationPayloads = [];
    if (syllabus.isPublished && studentValidation.ids.length > 0) {
      for (const studentId of studentValidation.ids) {
        notificationPayloads.push({
          recipient: studentId,
          sender: req.user._id,
          title: "New Syllabus Assigned",
          message: `Syllabus "${syllabus.title}" for ${subject.name} is now available for learning.${
            cleanModules.length > 0
              ? ` (${cleanModules.length} module${cleanModules.length === 1 ? "" : "s"})`
              : ""
          }`,
          type: "syllabus",
          link: `/student/learning/${syllabus._id}`,
        });
      }
    }

    if (
      resolvedFacultyId &&
      String(resolvedFacultyId) !== String(req.user._id)
    ) {
      notificationPayloads.push({
        recipient: resolvedFacultyId,
        sender: req.user._id,
        title: "Syllabus Added to Your Subject",
        message: `Syllabus "${syllabus.title}" (${subject.name}) was created${
          studentValidation.ids.length > 0
            ? ` and assigned to ${studentValidation.ids.length} student(s).`
            : "."
        }`,
        type: "syllabus",
        link: "/faculty#syllabus-management",
      });
    }

    await dispatchNotificationsSafely(notificationPayloads);

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(201).json({
      message: "Syllabus created successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateSyllabus = async (req, res) => {
  try {
    const { syllabusId } = req.params;
    if (!isValidObjectId(syllabusId)) {
      return res.status(400).json({ message: "Invalid syllabus ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to update this syllabus.",
      });
    }

    const previousAssignedIds = new Set(
      (syllabus.assignedStudents || []).map((id) => String(id))
    );
    const wasPublished = Boolean(syllabus.isPublished);

    const { title, description, assignedStudents, isPublished } = req.body || {};

    if (title !== undefined) {
      if (!String(title || "").trim()) {
        return res.status(400).json({ message: "Syllabus title cannot be empty." });
      }
      syllabus.title = String(title).trim();
    }

    if (description !== undefined) {
      syllabus.description = String(description || "").trim();
    }

    if (assignedStudents !== undefined) {
      const studentValidation = await validateStudentIds(assignedStudents);
      if (studentValidation.error) {
        return res.status(400).json({ message: studentValidation.error });
      }
      syllabus.assignedStudents = studentValidation.ids;
    }

    if (typeof isPublished === "boolean") {
      syllabus.isPublished = isPublished;
    }

    await syllabus.save();

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    if (populated.isPublished && (populated.assignedStudents || []).length > 0) {
      const subjectName = populated.subjectId?.name || "your course";
      const targetStudents = (!wasPublished && populated.isPublished)
        ? populated.assignedStudents
        : populated.assignedStudents.filter(
            (st) => !previousAssignedIds.has(String(st._id || st))
          );

      if (targetStudents.length > 0) {
        await dispatchNotificationsSafely(
          targetStudents.map((studentDoc) => ({
            recipient: studentDoc._id || studentDoc,
            sender: req.user._id,
            title: !wasPublished ? "Syllabus Published" : "New Syllabus Assigned",
            message: `Syllabus "${populated.title}" for ${subjectName} is now available for learning.`,
            type: "syllabus",
            link: `/student/learning/${populated._id}`,
          }))
        );
      }
    }

    return res.status(200).json({
      message: "Syllabus updated successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteSyllabus = async (req, res) => {
  try {
    const { syllabusId } = req.params;
    if (!isValidObjectId(syllabusId)) {
      return res.status(400).json({ message: "Invalid syllabus ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to delete this syllabus.",
      });
    }

    const pdfDeletes = [];
    for (const mod of syllabus.modules || []) {
      for (const mat of mod.materials || []) {
        if (mat.gridFsFileId) {
          pdfDeletes.push(deleteLearningPdfAsset(mat.gridFsFileId));
        }
      }
    }

    await Promise.all([
      ...pdfDeletes,
      ReadingSession.deleteMany({ syllabusId: syllabus._id }),
      ModuleProgress.deleteMany({ syllabusId: syllabus._id }),
      Syllabus.deleteOne({ _id: syllabus._id }),
    ]);

    return res.status(200).json({ message: "Syllabus deleted successfully." });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const addModule = async (req, res) => {
  try {
    const { syllabusId } = req.params;
    const { title, description = "", minReadingMinutes = 0, order } = req.body || {};

    if (!isValidObjectId(syllabusId)) {
      return res.status(400).json({ message: "Invalid syllabus ID." });
    }

    if (!String(title || "").trim()) {
      return res.status(400).json({ message: "Module title is required." });
    }

    const minMins = parseMinReadingMinutes(minReadingMinutes);
    if (minMins === null) {
      return res.status(400).json({
        message: "Minimum reading time must be between 0 and 600 minutes.",
      });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to modify modules in this syllabus.",
      });
    }

    const parsedOrder = Number.isInteger(Number(order)) && Number(order) >= 1
      ? Number(order)
      : syllabus.modules.length + 1;

    syllabus.modules.push({
      order: parsedOrder,
      title: String(title).trim(),
      description: String(description || "").trim(),
      minReadingMinutes: minMins,
      materials: [],
    });

    normalizeModuleOrders(syllabus.modules);
    await syllabus.save();

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    if (populated.isPublished && (populated.assignedStudents || []).length > 0) {
      const subjectLabel = populated.subjectId?.name || "your course";
      const cleanModTitle = String(title).trim();
      await dispatchNotificationsSafely(
        populated.assignedStudents.map((studentDoc) => ({
          recipient: studentDoc._id || studentDoc,
          sender: req.user._id,
          title: "New Syllabus Module Added",
          message: `Module "${cleanModTitle}" was added to syllabus "${populated.title}" (${subjectLabel}).`,
          type: "syllabus",
          link: `/student/learning/${populated._id}`,
        }))
      );
    }

    return res.status(201).json({
      message: "Module added successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const updateModule = async (req, res) => {
  try {
    const { syllabusId, moduleId } = req.params;
    if (!isValidObjectId(syllabusId) || !isValidObjectId(moduleId)) {
      return res.status(400).json({ message: "Invalid syllabus or module ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to modify modules in this syllabus.",
      });
    }

    const mod = syllabus.modules.id(moduleId);
    if (!mod) {
      return res.status(404).json({ message: "Module not found." });
    }

    const { title, description, minReadingMinutes, order } = req.body || {};

    if (title !== undefined) {
      if (!String(title || "").trim()) {
        return res.status(400).json({ message: "Module title cannot be empty." });
      }
      mod.title = String(title).trim();
    }

    if (description !== undefined) {
      mod.description = String(description || "").trim();
    }

    if (minReadingMinutes !== undefined) {
      const minMins = parseMinReadingMinutes(minReadingMinutes);
      if (minMins === null) {
        return res.status(400).json({
          message: "Minimum reading time must be between 0 and 600 minutes.",
        });
      }
      mod.minReadingMinutes = minMins;
    }

    if (order !== undefined) {
      const orderNum = Number(order);
      if (!Number.isInteger(orderNum) || orderNum < 1) {
        return res.status(400).json({ message: "Module order must be a positive integer." });
      }
      mod.order = orderNum;
      normalizeModuleOrders(syllabus.modules);
    }

    await syllabus.save();

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({
      message: "Module updated successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteModule = async (req, res) => {
  try {
    const { syllabusId, moduleId } = req.params;
    if (!isValidObjectId(syllabusId) || !isValidObjectId(moduleId)) {
      return res.status(400).json({ message: "Invalid syllabus or module ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to modify modules in this syllabus.",
      });
    }

    const mod = syllabus.modules.id(moduleId);
    if (!mod) {
      return res.status(404).json({ message: "Module not found." });
    }

    const deletes = (mod.materials || [])
      .filter((mat) => mat.gridFsFileId)
      .map((mat) => deleteLearningPdfAsset(mat.gridFsFileId));

    mod.deleteOne();
    normalizeModuleOrders(syllabus.modules);
    await syllabus.save();

    await Promise.all([
      ...deletes,
      ReadingSession.deleteMany({ syllabusId: syllabus._id, moduleId }),
      ModuleProgress.deleteMany({ syllabusId: syllabus._id, moduleId }),
    ]);

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({
      message: "Module deleted successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const uploadModulePdf = async (req, res) => {
  try {
    const { syllabusId, moduleId } = req.params;
    const { title, minReadingMinutes = 0 } = req.body || {};

    if (!isValidObjectId(syllabusId) || !isValidObjectId(moduleId)) {
      return res.status(400).json({ message: "Invalid syllabus or module ID." });
    }

    if (!req.file?.buffer) {
      return res.status(400).json({ message: "Please select a PDF file to upload." });
    }

    const minMins = parseMinReadingMinutes(minReadingMinutes);
    if (minMins === null) {
      return res.status(400).json({
        message: "PDF minimum reading time must be between 0 and 600 minutes.",
      });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to upload materials to this syllabus.",
      });
    }

    const mod = syllabus.modules.id(moduleId);
    if (!mod) {
      return res.status(404).json({ message: "Module not found." });
    }

    const uploaded = await uploadLearningPdfAsset({
      buffer: req.file.buffer,
      originalName: req.file.originalname,
      uploadedBy: req.user._id,
    });

    const materialTitle =
      String(title || "").trim() ||
      String(req.file.originalname || "Study Material").replace(/\.pdf$/i, "");

    mod.materials.push({
      title: materialTitle,
      originalName: req.file.originalname || "material.pdf",
      gridFsFileId: uploaded.gridFsFileId,
      fileSize: req.file.size,
      pageCount: uploaded.pageCount,
      minReadingMinutes: minMins,
      uploadedBy: req.user._id,
    });

    await syllabus.save();

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    if (populated.isPublished && (populated.assignedStudents || []).length > 0) {
      const pageCount = Number(uploaded.pageCount) || 0;
      const pageInfo = pageCount > 0 ? ` (${pageCount} page${pageCount === 1 ? "" : "s"})` : "";
      await dispatchNotificationsSafely(
        populated.assignedStudents.map((studentDoc) => ({
          recipient: studentDoc._id || studentDoc,
          sender: req.user._id,
          title: "New Study PDF Material Added",
          message: `PDF "${materialTitle}"${pageInfo} was uploaded to module "${mod.title}" in "${populated.title}".`,
          type: "syllabus",
          link: `/student/learning/${populated._id}`,
        }))
      );
    }

    return res.status(201).json({
      message: "PDF learning material uploaded successfully.",
      syllabus: populated,
    });
  } catch (error) {
    const status = error?.statusCode || 500;
    return res.status(status).json({ message: error.message });
  }
};

export const updateModulePdf = async (req, res) => {
  try {
    const { syllabusId, moduleId, materialId } = req.params;
    if (
      !isValidObjectId(syllabusId) ||
      !isValidObjectId(moduleId) ||
      !isValidObjectId(materialId)
    ) {
      return res.status(400).json({ message: "Invalid syllabus, module, or material ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to update materials in this syllabus.",
      });
    }

    const mod = syllabus.modules.id(moduleId);
    const mat = mod?.materials?.id(materialId);
    if (!mat) {
      return res.status(404).json({ message: "PDF material not found." });
    }

    const { title, minReadingMinutes } = req.body || {};

    if (title !== undefined) {
      if (!String(title || "").trim()) {
        return res.status(400).json({ message: "Material title cannot be empty." });
      }
      mat.title = String(title).trim();
    }

    if (minReadingMinutes !== undefined) {
      const minMins = parseMinReadingMinutes(minReadingMinutes);
      if (minMins === null) {
        return res.status(400).json({
          message: "Minimum reading time must be between 0 and 600 minutes.",
        });
      }
      mat.minReadingMinutes = minMins;
    }

    await syllabus.save();

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({
      message: "PDF material settings updated successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const deleteModulePdf = async (req, res) => {
  try {
    const { syllabusId, moduleId, materialId } = req.params;
    if (
      !isValidObjectId(syllabusId) ||
      !isValidObjectId(moduleId) ||
      !isValidObjectId(materialId)
    ) {
      return res.status(400).json({ message: "Invalid syllabus, module, or material ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to remove materials from this syllabus.",
      });
    }

    const mod = syllabus.modules.id(moduleId);
    const mat = mod?.materials?.id(materialId);
    if (!mat) {
      return res.status(404).json({ message: "PDF material not found." });
    }

    const fileId = mat.gridFsFileId;
    mat.deleteOne();
    await syllabus.save();

    await Promise.all([
      deleteLearningPdfAsset(fileId),
      ReadingSession.deleteMany({ syllabusId: syllabus._id, moduleId, materialId }),
    ]);

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({
      message: "PDF material deleted successfully.",
      syllabus: populated,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// =========================================================
// SYLLABUS READ & STUDENT LEARNING WORKFLOW
// =========================================================

export const listSyllabi = async (req, res) => {
  try {
    if (req.user.role === "student") {
      const syllabi = await Syllabus.find({
        assignedStudents: req.user._id,
        isPublished: true,
      })
        .populate("subjectId", "name subjectCode semester department")
        .populate("facultyId", "name")
        .sort({ createdAt: -1 });

      const syllabusIds = syllabi.map((s) => s._id);
      const [progressDocs, sessions] = await Promise.all([
        ModuleProgress.find({
          studentId: req.user._id,
          syllabusId: { $in: syllabusIds },
        }),
        ReadingSession.find({
          studentId: req.user._id,
          syllabusId: { $in: syllabusIds },
        }),
      ]);

      const shaped = syllabi.map((syl) => {
        const sProg = progressDocs.filter(
          (p) => String(p.syllabusId) === String(syl._id)
        );
        const sSess = sessions.filter(
          (s) => String(s.syllabusId) === String(syl._id)
        );
        return buildStudentSyllabusView(syl, sProg, sSess);
      });

      return res.status(200).json({ count: shaped.length, syllabi: shaped });
    }

    if (req.user.role === "faculty") {
      const facultySubjects = await Subject.find({ facultyId: req.user._id }).select(
        "_id"
      );
      const subjectIds = facultySubjects.map((s) => s._id);

      const syllabi = await Syllabus.find({
        $or: [{ facultyId: req.user._id }, { subjectId: { $in: subjectIds } }],
      })
        .populate("subjectId", "name subjectCode semester department facultyId")
        .populate("assignedStudents", "name enrollmentNumber department")
        .sort({ createdAt: -1 });

      return res.status(200).json({ count: syllabi.length, syllabi });
    }

    if (req.user.role === "admin") {
      const syllabi = await Syllabus.find({})
        .populate("subjectId", "name subjectCode semester department facultyId")
        .populate("facultyId", "name")
        .populate("assignedStudents", "name enrollmentNumber department")
        .sort({ createdAt: -1 });

      return res.status(200).json({ count: syllabi.length, syllabi });
    }

    return res.status(403).json({ message: "Access denied" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getSyllabusDetail = async (req, res) => {
  try {
    const { syllabusId } = req.params;
    if (!isValidObjectId(syllabusId)) {
      return res.status(400).json({ message: "Invalid syllabus ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("facultyId", "name");

    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    if (req.user.role === "student") {
      if (!syllabus.isPublished || !isStudentAssigned(req.user._id, syllabus)) {
        return res.status(403).json({
          message: "You are not assigned to this syllabus.",
        });
      }

      const [progressDocs, sessions] = await Promise.all([
        ModuleProgress.find({
          studentId: req.user._id,
          syllabusId: syllabus._id,
        }),
        ReadingSession.find({
          studentId: req.user._id,
          syllabusId: syllabus._id,
        }),
      ]);

      const shaped = buildStudentSyllabusView(syllabus, progressDocs, sessions);
      return res.status(200).json({ syllabus: shaped });
    }

    const allowed = await canManageSyllabus(req.user, syllabus);
    if (!allowed) {
      return res.status(403).json({
        message: "You are not authorized to view this syllabus.",
      });
    }

    const populated = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("facultyId", "name")
      .populate("assignedStudents", "name enrollmentNumber department");

    return res.status(200).json({ syllabus: populated });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const startModule = async (req, res) => {
  try {
    const { syllabusId, moduleId } = req.params;
    if (!isValidObjectId(syllabusId) || !isValidObjectId(moduleId)) {
      return res.status(400).json({ message: "Invalid syllabus or module ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus || !syllabus.isPublished) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    if (!isStudentAssigned(req.user._id, syllabus)) {
      return res.status(403).json({
        message: "You are not assigned to this syllabus.",
      });
    }

    const [progressDocs, sessions] = await Promise.all([
      ModuleProgress.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
      ReadingSession.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
    ]);

    const currentView = buildStudentSyllabusView(syllabus, progressDocs, sessions);
    const targetModule = currentView.modules.find(
      (m) => String(m._id) === String(moduleId)
    );

    if (!targetModule) {
      return res.status(404).json({ message: "Module not found." });
    }

    if (targetModule.isLocked) {
      return res.status(403).json({
        message: "This module is locked. Complete the previous module first.",
      });
    }

    const now = new Date();
    let progress = await ModuleProgress.findOne({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleId,
    });

    if (!progress) {
      progress = await ModuleProgress.create({
        studentId: req.user._id,
        syllabusId: syllabus._id,
        moduleId,
        status: "in_progress",
        startedAt: now,
        lastAccessedAt: now,
      });
    } else {
      if (progress.status === "not_started") {
        progress.status = "in_progress";
      }
      if (!progress.startedAt) {
        progress.startedAt = now;
      }
      progress.lastAccessedAt = now;
      await progress.save();
    }

    const updatedProgressDocs = await ModuleProgress.find({
      studentId: req.user._id,
      syllabusId: syllabus._id,
    });

    const populatedSyl = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department")
      .populate("facultyId", "name");

    return res.status(200).json({
      message: "Module started. Reading progress tracking is ready.",
      syllabus: buildStudentSyllabusView(populatedSyl, updatedProgressDocs, sessions),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const completeModule = async (req, res) => {
  try {
    const { syllabusId, moduleId } = req.params;
    if (!isValidObjectId(syllabusId) || !isValidObjectId(moduleId)) {
      return res.status(400).json({ message: "Invalid syllabus or module ID." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus || !syllabus.isPublished) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    if (!isStudentAssigned(req.user._id, syllabus)) {
      return res.status(403).json({
        message: "You are not assigned to this syllabus.",
      });
    }

    const [progressDocs, sessions] = await Promise.all([
      ModuleProgress.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
      ReadingSession.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
    ]);

    const currentView = buildStudentSyllabusView(syllabus, progressDocs, sessions);
    const targetModule = currentView.modules.find(
      (m) => String(m._id) === String(moduleId)
    );

    if (!targetModule) {
      return res.status(404).json({ message: "Module not found." });
    }

    if (targetModule.isLocked) {
      return res.status(403).json({
        message: "Locked modules cannot be completed.",
      });
    }

    if (targetModule.status === "not_started") {
      return res.status(400).json({
        message: "Click Start Module before marking this module complete.",
      });
    }

    if (targetModule.status === "completed") {
      const populatedSyl = await Syllabus.findById(syllabus._id)
        .populate("subjectId", "name subjectCode semester department")
        .populate("facultyId", "name");
      return res.status(200).json({
        message: "Module is already marked as completed.",
        syllabus: buildStudentSyllabusView(populatedSyl, progressDocs, sessions),
      });
    }

    if (targetModule.remainingRequiredSeconds > 0) {
      return res.status(400).json({
        message: `Minimum module reading duration not met. ${formatDurationHMS(
          targetModule.remainingRequiredSeconds
        )} remaining.`,
        remainingSeconds: targetModule.remainingRequiredSeconds,
      });
    }

    const unmetMaterial = targetModule.materials.find(
      (m) => m.remainingRequiredSeconds > 0
    );
    if (unmetMaterial) {
      return res.status(400).json({
        message: `Minimum reading duration not met for PDF "${unmetMaterial.title}". ${formatDurationHMS(
          unmetMaterial.remainingRequiredSeconds
        )} remaining.`,
        remainingSeconds: unmetMaterial.remainingRequiredSeconds,
      });
    }

    // Close any open active session cleanly only after reading duration validation succeeds
    await closeActiveSessionsForStudent(req.user._id, "completed");

    const freshSessions = await ReadingSession.find({
      studentId: req.user._id,
      syllabusId: syllabus._id,
    });
    const freshView = buildStudentSyllabusView(syllabus, progressDocs, freshSessions);
    const freshTarget = freshView.modules.find(
      (m) => String(m._id) === String(moduleId)
    );

    const now = new Date();
    const progress = await ModuleProgress.findOne({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleId,
    });

    if (!progress) {
      return res.status(400).json({
        message: "Start the module before completing it.",
      });
    }

    progress.status = "completed";
    progress.completedAt = now;
    progress.lastAccessedAt = now;
    progress.activeReadingSeconds = freshTarget.activeReadingSeconds;
    await progress.save();

    const updatedProgressDocs = await ModuleProgress.find({
      studentId: req.user._id,
      syllabusId: syllabus._id,
    });
    const populatedSyl = await Syllabus.findById(syllabus._id)
      .populate("subjectId", "name subjectCode semester department facultyId")
      .populate("facultyId", "name");

    const studentView = buildStudentSyllabusView(
      populatedSyl,
      updatedProgressDocs,
      freshSessions
    );
    const completedSummary = studentView.summary || {};
    const syllabusCompleted = Boolean(completedSummary.allCompleted);
    const totalModsCount = Number(completedSummary.totalModules) || 0;
    const completedModsCount = Number(completedSummary.completedModules) || 0;
    const subjectLabel = populatedSyl.subjectId?.name || "Course";
    const studentIdentity = req.user.enrollmentNumber
      ? `${req.user.name} (${req.user.enrollmentNumber})`
      : req.user.name;

    const completionNotifications = [
      {
        recipient: req.user._id,
        sender: populatedSyl.facultyId?._id || populatedSyl.facultyId || null,
        title: syllabusCompleted ? "Syllabus Completed" : "Module Completed",
        message: syllabusCompleted
          ? `Congratulations! You completed all ${totalModsCount} modules of "${populatedSyl.title}" (${subjectLabel}) · Reading time: ${completedSummary.totalActiveReadingFormatted}.`
          : `You completed module "${targetModule.title}" in "${populatedSyl.title}" (${completedModsCount}/${totalModsCount} completed). Next module unlocked.`,
        type: "completion",
        link: `/student/learning/${populatedSyl._id}`,
      },
    ];

    const instructors = await resolveInstructorRecipients(populatedSyl, req.user._id);
    for (const instructor of instructors) {
      const targetDash = instructor.role === "admin" ? "/admin" : "/faculty";
      completionNotifications.push({
        recipient: instructor._id,
        sender: req.user._id,
        title: syllabusCompleted
          ? "Student Completed Syllabus"
          : "Student Completed Module",
        message: syllabusCompleted
          ? `${studentIdentity} completed all ${totalModsCount} modules of "${populatedSyl.title}" (${subjectLabel}) · Total reading: ${completedSummary.totalActiveReadingFormatted}.`
          : `${studentIdentity} completed module "${targetModule.title}" (${completedModsCount}/${totalModsCount}) in "${populatedSyl.title}".`,
        type: "completion",
        link: `${targetDash}#reading-analytics`,
      });
    }

    await dispatchNotificationsSafely(completionNotifications);

    return res.status(200).json({
      message: syllabusCompleted
        ? "Syllabus completed! Congratulations on finishing all modules."
        : "Module completed! Next sequential module is now unlocked.",
      syllabus: studentView,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// =========================================================
// AUTH-GUARDED PDF STREAM & READING SESSION TRACKING
// =========================================================

export const streamMaterialPdf = async (req, res) => {
  try {
    const { syllabusId, moduleId, materialId } = req.params;
    if (
      !isValidObjectId(syllabusId) ||
      !isValidObjectId(moduleId) ||
      !isValidObjectId(materialId)
    ) {
      return res.status(400).json({ message: "Invalid PDF request parameters." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    const mod = syllabus.modules.id(moduleId);
    const mat = mod?.materials?.id(materialId);
    if (!mod || !mat) {
      return res.status(404).json({ message: "Learning PDF was not found." });
    }

    if (req.user.role === "student") {
      if (!syllabus.isPublished || !isStudentAssigned(req.user._id, syllabus)) {
        return res.status(403).json({
          message: "You are not assigned to access this learning PDF.",
        });
      }

      const [progressDocs, sessions] = await Promise.all([
        ModuleProgress.find({
          studentId: req.user._id,
          syllabusId: syllabus._id,
        }),
        ReadingSession.find({
          studentId: req.user._id,
          syllabusId: syllabus._id,
        }),
      ]);

      const view = buildStudentSyllabusView(syllabus, progressDocs, sessions);
      const shapedMod = view.modules.find((m) => String(m._id) === String(moduleId));

      if (!shapedMod || shapedMod.isLocked) {
        return res.status(403).json({
          message: "This module is locked. Complete the previous module first.",
        });
      }

      if (shapedMod.status === "not_started") {
        return res.status(403).json({
          message: "Click Start Module before opening module PDFs.",
        });
      }
    } else {
      const allowed = await canManageSyllabus(req.user, syllabus);
      if (!allowed) {
        return res.status(403).json({
          message: "You are not authorized to access this PDF.",
        });
      }
    }

    const asset = await getLearningPdfFile(mat.gridFsFileId);
    if (!asset) {
      return res.status(404).json({ message: "PDF binary not found in storage." });
    }

    res.setHeader("Content-Type", "application/pdf");
    if (Number.isFinite(Number(asset.file?.length)) && Number(asset.file.length) > 0) {
      res.setHeader("Content-Length", String(asset.file.length));
    }
    res.setHeader("Accept-Ranges", "none");
    res.setHeader(
      "Content-Disposition",
      `inline; filename="${String(mat.originalName || "material.pdf").replace(/"/g, "")}"`
    );
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("X-Content-Type-Options", "nosniff");

    const stream = asset.bucket.openDownloadStream(asset.file._id);
    const cleanupStream = () => {
      if (!res.writableEnded && typeof stream.destroy === "function") {
        stream.destroy();
      }
    };
    res.on("close", cleanupStream);
    stream.on("error", () => {
      if (!res.headersSent) {
        res.status(500).json({ message: "Failed to stream PDF document." });
      }
    });
    return stream.pipe(res);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const startReadingSession = async (req, res) => {
  try {
    const { syllabusId, moduleId, materialId, page } = req.body || {};
    if (
      !isValidObjectId(syllabusId) ||
      !isValidObjectId(moduleId) ||
      !isValidObjectId(materialId)
    ) {
      return res.status(400).json({ message: "Valid syllabus, module, and material IDs are required." });
    }

    const syllabus = await Syllabus.findById(syllabusId);
    if (!syllabus || !syllabus.isPublished) {
      return res.status(404).json({ message: "Syllabus not found." });
    }

    if (!isStudentAssigned(req.user._id, syllabus)) {
      return res.status(403).json({
        message: "You are not assigned to this syllabus.",
      });
    }

    const [progressDocs, existingSessions] = await Promise.all([
      ModuleProgress.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
      ReadingSession.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
      }),
    ]);

    const view = buildStudentSyllabusView(syllabus, progressDocs, existingSessions);
    const targetMod = view.modules.find((m) => String(m._id) === String(moduleId));
    if (!targetMod) {
      return res.status(404).json({ message: "Module not found." });
    }

    if (targetMod.isLocked) {
      return res.status(403).json({
        message: "Module is locked. Complete the previous module first.",
      });
    }

    if (targetMod.status === "not_started") {
      return res.status(400).json({
        message: "Click Start Module before starting a PDF reading session.",
      });
    }

    const targetMat = targetMod.materials.find(
      (m) => String(m._id) === String(materialId)
    );
    if (!targetMat) {
      return res.status(404).json({ message: "PDF material not found in this module." });
    }

    // Prevent concurrent/overlapping active sessions across tabs for this student
    await closeActiveSessionsForStudent(req.user._id, "paused");

    const maxPage = Math.max(1, Number(targetMat.pageCount) || 5000);
    const requestedPage = Number.parseInt(page, 10);
    const resumePage =
      Number.isInteger(requestedPage) && requestedPage >= 1
        ? Math.min(maxPage, requestedPage)
        : Math.min(maxPage, Math.max(1, Number(targetMat.lastViewedPage) || 1));

    const now = new Date();
    const session = await ReadingSession.create({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleId,
      materialId,
      sessionToken: crypto.randomUUID(),
      startedAt: now,
      lastHeartbeatAt: now,
      activeDurationSeconds: 0,
      lastViewedPage: resumePage,
      pagesViewed: [resumePage],
      sessionStatus: "active",
    });

    const allModSessions = await ReadingSession.find({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleId,
    });
    const rawModDoc = syllabus.modules.id(moduleId);
    await syncModuleProgressSnapshot({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleDoc: rawModDoc,
      sessionsForModule: allModSessions,
    });

    return res.status(201).json({
      sessionToken: session.sessionToken,
      startedAt: session.startedAt,
      lastViewedPage: resumePage,
      pagesViewed: Array.from(new Set([...(targetMat.pagesViewed || []), resumePage])).sort(
        (a, b) => a - b
      ),
      materialActiveSeconds: targetMat.activeReadingSeconds,
      moduleActiveSeconds: targetMod.activeReadingSeconds,
      requiredMaterialSeconds: targetMat.requiredSeconds,
      requiredModuleSeconds: targetMod.requiredSeconds,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const heartbeatReadingSession = async (req, res) => {
  try {
    const { sessionToken } = req.params;
    const { page, totalPages } = req.body || {};

    if (!sessionToken || typeof sessionToken !== "string") {
      return res.status(400).json({ message: "Session token is required." });
    }

    const session = await ReadingSession.findOne({
      sessionToken,
      studentId: req.user._id,
    });

    if (!session) {
      return res.status(404).json({ message: "Reading session not found." });
    }

    if (session.sessionStatus !== "active") {
      return res.status(409).json({
        message: "Reading session is no longer active. Resume reading to start a new session.",
        sessionStatus: session.sessionStatus,
      });
    }

    const syllabus = await Syllabus.findById(session.syllabusId);
    const modDoc = syllabus?.modules?.id(session.moduleId);
    const matDoc = modDoc?.materials?.id(session.materialId);
    if (!syllabus || !modDoc || !matDoc) {
      return res.status(404).json({ message: "Material no longer exists." });
    }

    const now = new Date();
    const rawElapsedSinceHeartbeat = Math.max(
      0,
      Math.floor((now.getTime() - new Date(session.lastHeartbeatAt).getTime()) / 1000)
    );
    const totalWallClockElapsed = Math.max(
      0,
      Math.floor((now.getTime() - new Date(session.startedAt).getTime()) / 1000)
    );
    const remainingWallBudget = Math.max(
      0,
      totalWallClockElapsed - Number(session.activeDurationSeconds || 0)
    );
    const creditedSeconds = Math.min(
      rawElapsedSinceHeartbeat,
      HEARTBEAT_MAX_CREDIT_SECONDS,
      remainingWallBudget
    );

    session.activeDurationSeconds = Number(session.activeDurationSeconds || 0) + creditedSeconds;
    session.lastHeartbeatAt = now;

    const authoritativePages = Number(matDoc.pageCount) || Number(totalPages) || 5000;
    const parsedPage = Number.parseInt(page, 10);
    if (Number.isInteger(parsedPage) && parsedPage >= 1) {
      const clampedPage = Math.min(Math.max(1, authoritativePages), parsedPage);
      session.lastViewedPage = clampedPage;
      const pageSet = new Set([...(session.pagesViewed || []), clampedPage]);
      session.pagesViewed = Array.from(pageSet).sort((a, b) => a - b);
    }

    await session.save();

    const modSessions = await ReadingSession.find({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleId: session.moduleId,
    });
    const updatedProgress = await syncModuleProgressSnapshot({
      studentId: req.user._id,
      syllabusId: syllabus._id,
      moduleDoc: modDoc,
      sessionsForModule: modSessions,
    });

    const { moduleSeconds, materialStats } =
      aggregateStudentSyllabusSessions(modSessions);
    const matStats = materialStats.get(String(session.materialId));
    const moduleActiveSeconds = moduleSeconds.get(String(session.moduleId)) || 0;
    const materialActiveSeconds = matStats?.activeReadingSeconds || 0;

    const matMinSeconds = Math.round((Number(matDoc.minReadingMinutes) || 0) * 60);
    const modMinSeconds = Math.round((Number(modDoc.minReadingMinutes) || 0) * 60);

    return res.status(200).json({
      sessionActiveSeconds: session.activeDurationSeconds,
      materialActiveSeconds,
      moduleActiveSeconds,
      materialRemainingSeconds: Math.max(0, matMinSeconds - materialActiveSeconds),
      moduleRemainingSeconds: Math.max(0, modMinSeconds - moduleActiveSeconds),
      lastViewedPage: session.lastViewedPage,
      pagesViewed:
        updatedProgress?.materialProgress?.find(
          (m) => String(m.materialId) === String(session.materialId)
        )?.pagesViewed || session.pagesViewed,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const endReadingSession = async (req, res) => {
  try {
    const { sessionToken } = req.params;
    const { page, totalPages, reason = "paused" } = req.body || {};

    if (!sessionToken || typeof sessionToken !== "string") {
      return res.status(400).json({ message: "Session token is required." });
    }

    const session = await ReadingSession.findOne({
      sessionToken,
      studentId: req.user._id,
    });

    if (!session) {
      return res.status(404).json({ message: "Reading session not found." });
    }

    const syllabus = await Syllabus.findById(session.syllabusId);
    const modDoc = syllabus?.modules?.id(session.moduleId);
    const matDoc = modDoc?.materials?.id(session.materialId);

    if (session.sessionStatus === "active") {
      const now = new Date();
      const rawElapsed = Math.max(
        0,
        Math.floor((now.getTime() - new Date(session.lastHeartbeatAt).getTime()) / 1000)
      );
      const wallElapsed = Math.max(
        0,
        Math.floor((now.getTime() - new Date(session.startedAt).getTime()) / 1000)
      );
      const budget = Math.max(0, wallElapsed - Number(session.activeDurationSeconds || 0));
      const credited = Math.min(rawElapsed, HEARTBEAT_MAX_CREDIT_SECONDS, budget);

      session.activeDurationSeconds = Number(session.activeDurationSeconds || 0) + credited;
      session.lastHeartbeatAt = now;
      session.endedAt = now;
      session.sessionStatus = VALID_SESSION_END_REASONS.has(reason)
        ? reason
        : "paused";

      const maxPages = Number(matDoc?.pageCount) || Number(totalPages) || 5000;
      const parsedPage = Number.parseInt(page, 10);
      if (Number.isInteger(parsedPage) && parsedPage >= 1) {
        const clamped = Math.min(Math.max(1, maxPages), parsedPage);
        session.lastViewedPage = clamped;
        session.pagesViewed = Array.from(
          new Set([...(session.pagesViewed || []), clamped])
        ).sort((a, b) => a - b);
      }

      await session.save();
    }

    let moduleActiveSeconds = session.activeDurationSeconds;
    let materialActiveSeconds = session.activeDurationSeconds;

    if (syllabus && modDoc) {
      const modSessions = await ReadingSession.find({
        studentId: req.user._id,
        syllabusId: syllabus._id,
        moduleId: session.moduleId,
      });
      await syncModuleProgressSnapshot({
        studentId: req.user._id,
        syllabusId: syllabus._id,
        moduleDoc: modDoc,
        sessionsForModule: modSessions,
      });
      const agg = aggregateStudentSyllabusSessions(modSessions);
      moduleActiveSeconds = agg.moduleSeconds.get(String(session.moduleId)) || 0;
      materialActiveSeconds =
        agg.materialStats.get(String(session.materialId))?.activeReadingSeconds || 0;
    }

    return res.status(200).json({
      sessionStatus: session.sessionStatus,
      sessionActiveSeconds: session.activeDurationSeconds,
      materialActiveSeconds,
      moduleActiveSeconds,
      lastViewedPage: session.lastViewedPage,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// =========================================================
// ANALYTICS: STUDENT & FACULTY / ADMIN
// =========================================================

export const getStudentReadingAnalytics = async (req, res) => {
  try {
    const syllabi = await Syllabus.find({
      assignedStudents: req.user._id,
      isPublished: true,
    })
      .populate("subjectId", "name subjectCode semester department")
      .sort({ createdAt: -1 });

    const syllabusIds = syllabi.map((s) => s._id);
    const [progressDocs, sessions] = await Promise.all([
      ModuleProgress.find({
        studentId: req.user._id,
        syllabusId: { $in: syllabusIds },
      }),
      ReadingSession.find({
        studentId: req.user._id,
        syllabusId: { $in: syllabusIds },
      }),
    ]);

    let totalLearningSeconds = 0;
    let totalModulesStarted = 0;
    let totalModulesCompleted = 0;
    let lastReadingAt = null;
    let currentModule = null;
    const openedMaterialKeys = new Set();

    for (const session of sessions) {
      openedMaterialKeys.add(
        `${session.syllabusId}:${session.moduleId}:${session.materialId}`
      );
    }

    const subjectProgress = [];

    for (const syl of syllabi) {
      const sProg = progressDocs.filter(
        (p) => String(p.syllabusId) === String(syl._id)
      );
      const sSess = sessions.filter(
        (s) => String(s.syllabusId) === String(syl._id)
      );
      const view = buildStudentSyllabusView(syl, sProg, sSess);

      totalLearningSeconds += view.summary.totalActiveReadingSeconds;
      totalModulesStarted += view.summary.startedModules;
      totalModulesCompleted += view.summary.completedModules;

      if (
        view.summary.lastReadingAt &&
        (!lastReadingAt || new Date(view.summary.lastReadingAt) > new Date(lastReadingAt))
      ) {
        lastReadingAt = view.summary.lastReadingAt;
      }

      for (const mod of view.modules) {
        if (mod.status === "in_progress") {
          const modTime = mod.lastAccessedAt || mod.startedAt;
          if (
            !currentModule ||
            (modTime &&
              (!currentModule.lastAccessedAt ||
                new Date(modTime) > new Date(currentModule.lastAccessedAt)))
          ) {
            currentModule = {
              syllabusId: view._id,
              syllabusTitle: view.title,
              subjectName: view.subjectId?.name || "Subject",
              moduleId: mod._id,
              moduleTitle: mod.title,
              startedAt: mod.startedAt,
              lastAccessedAt: mod.lastAccessedAt,
              activeReadingSeconds: mod.activeReadingSeconds,
              activeReadingFormatted: mod.activeReadingFormatted,
            };
          }
        }
      }

      const pct =
        view.summary.totalModules > 0
          ? Math.round(
              (view.summary.completedModules / view.summary.totalModules) * 100
            )
          : 0;

      subjectProgress.push({
        syllabusId: view._id,
        syllabusTitle: view.title,
        subjectId: view.subjectId?._id || null,
        subjectName: view.subjectId?.name || "Subject",
        subjectCode: view.subjectId?.subjectCode || "",
        totalModules: view.summary.totalModules,
        completedModules: view.summary.completedModules,
        startedModules: view.summary.startedModules,
        progressPercentage: pct,
        activeReadingSeconds: view.summary.totalActiveReadingSeconds,
        activeReadingFormatted: view.summary.totalActiveReadingFormatted,
        lastReadingAt: view.summary.lastReadingAt,
      });
    }

    return res.status(200).json({
      analytics: {
        totalLearningSeconds,
        totalLearningFormatted: formatDurationHMS(totalLearningSeconds),
        totalPdfReadingSeconds: totalLearningSeconds,
        totalPdfReadingFormatted: formatDurationHMS(totalLearningSeconds),
        totalModulesStarted,
        totalModulesCompleted,
        currentModule,
        lastReadingAt,
        totalPdfsOpened: openedMaterialKeys.size,
        subjectProgress,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

export const getFacultyAdminReadingAnalytics = async (req, res) => {
  try {
    const { subjectId, syllabusId, search = "" } = req.query;

    let filter = {};
    if (req.user.role === "faculty") {
      const facultySubjects = await Subject.find({ facultyId: req.user._id }).select(
        "_id"
      );
      const subjectIds = facultySubjects.map((s) => s._id);
      filter = {
        $or: [{ facultyId: req.user._id }, { subjectId: { $in: subjectIds } }],
      };
    } else if (req.user.role !== "admin") {
      return res.status(403).json({ message: "Access denied" });
    }

    if (subjectId) {
      if (!isValidObjectId(subjectId)) {
        return res.status(400).json({ message: "Invalid subject filter ID." });
      }
      filter = { ...filter, subjectId };
    }

    if (syllabusId) {
      if (!isValidObjectId(syllabusId)) {
        return res.status(400).json({ message: "Invalid syllabus filter ID." });
      }
      filter = { ...filter, _id: syllabusId };
    }

    const syllabi = await Syllabus.find(filter)
      .populate("subjectId", "name subjectCode department semester")
      .populate("assignedStudents", "name enrollmentNumber department")
      .sort({ createdAt: -1 });

    const syllabusIds = syllabi.map((s) => s._id);
    const [progressDocs, sessions] = await Promise.all([
      ModuleProgress.find({ syllabusId: { $in: syllabusIds } }),
      ReadingSession.find({ syllabusId: { $in: syllabusIds } }),
    ]);

    const queryLower = String(search || "").trim().toLowerCase();
    const rows = [];
    const trackedStudents = new Set();
    let totalActiveSecondsAll = 0;
    let totalCompletedModuleRecords = 0;

    for (const syl of syllabi) {
      for (const student of syl.assignedStudents || []) {
        const studentKey = String(student._id);
        const stProg = progressDocs.filter(
          (p) =>
            String(p.syllabusId) === String(syl._id) &&
            String(p.studentId) === studentKey
        );
        const stSess = sessions.filter(
          (s) =>
            String(s.syllabusId) === String(syl._id) &&
            String(s.studentId) === studentKey
        );

        const view = buildStudentSyllabusView(syl, stProg, stSess);
        trackedStudents.add(studentKey);
        totalActiveSecondsAll += view.summary.totalActiveReadingSeconds;
        totalCompletedModuleRecords += view.summary.completedModules;

        for (const mod of view.modules) {
          if (mod.materials.length === 0) {
            const row = {
              rowKey: `${syl._id}-${studentKey}-${mod._id}-none`,
              studentId: student._id,
              studentName: student.name,
              enrollmentNumber: student.enrollmentNumber || "N/A",
              department: student.department || "",
              subjectId: syl.subjectId?._id || null,
              subjectName: syl.subjectId?.name || "Subject",
              subjectCode: syl.subjectId?.subjectCode || "",
              syllabusId: syl._id,
              syllabusTitle: syl.title,
              moduleId: mod._id,
              moduleOrder: mod.order,
              moduleName: mod.title,
              materialId: null,
              materialName: "No PDF uploaded",
              activeReadingSeconds: mod.activeReadingSeconds,
              activeReadingFormatted: mod.activeReadingFormatted,
              pagesViewedCount: 0,
              totalPages: 0,
              startedAt: mod.startedAt,
              lastReadingAt: mod.lastAccessedAt,
              moduleStatus: mod.status,
              minReadingMinutes: mod.minReadingMinutes,
              meetsMinimumDuration: mod.remainingRequiredSeconds === 0,
            };

            const matchSearch =
              !queryLower ||
              row.studentName.toLowerCase().includes(queryLower) ||
              row.enrollmentNumber.toLowerCase().includes(queryLower) ||
              row.subjectName.toLowerCase().includes(queryLower) ||
              row.moduleName.toLowerCase().includes(queryLower);

            if (matchSearch) rows.push(row);
          } else {
            for (const mat of mod.materials) {
              const row = {
                rowKey: `${syl._id}-${studentKey}-${mod._id}-${mat._id}`,
                studentId: student._id,
                studentName: student.name,
                enrollmentNumber: student.enrollmentNumber || "N/A",
                department: student.department || "",
                subjectId: syl.subjectId?._id || null,
                subjectName: syl.subjectId?.name || "Subject",
                subjectCode: syl.subjectId?.subjectCode || "",
                syllabusId: syl._id,
                syllabusTitle: syl.title,
                moduleId: mod._id,
                moduleOrder: mod.order,
                moduleName: mod.title,
                materialId: mat._id,
                materialName: mat.title,
                activeReadingSeconds: mat.activeReadingSeconds,
                activeReadingFormatted: mat.activeReadingFormatted,
                pagesViewedCount: mat.pagesViewedCount,
                totalPages: mat.pageCount,
                startedAt: mod.startedAt,
                lastReadingAt: mat.lastReadAt || mod.lastAccessedAt,
                moduleStatus: mod.status,
                minReadingMinutes:
                  mat.minReadingMinutes || mod.minReadingMinutes || 0,
                meetsMinimumDuration:
                  mat.remainingRequiredSeconds === 0 &&
                  mod.remainingRequiredSeconds === 0,
              };

              const matchSearch =
                !queryLower ||
                row.studentName.toLowerCase().includes(queryLower) ||
                row.enrollmentNumber.toLowerCase().includes(queryLower) ||
                row.subjectName.toLowerCase().includes(queryLower) ||
                row.moduleName.toLowerCase().includes(queryLower) ||
                row.materialName.toLowerCase().includes(queryLower);

              if (matchSearch) rows.push(row);
            }
          }
        }
      }
    }

    return res.status(200).json({
      summary: {
        totalSyllabi: syllabi.length,
        totalStudentsTracked: trackedStudents.size,
        totalCompletedModuleRecords,
        totalActiveReadingSeconds: totalActiveSecondsAll,
        totalActiveReadingFormatted: formatDurationHMS(totalActiveSecondsAll),
        totalRows: rows.length,
      },
      rows,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
