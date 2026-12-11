import mongoose from "mongoose";
import Attendance from "../models/Attendance.js";
import Subject from "../models/Subject.js";
import Practical from "../models/Practical.js";
import User from "../models/User.js";

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const VALID_STATUSES = new Set(["present", "absent", "late"]);

const computeSummary = (records = []) => {
  const totalRecords = records.length;
  let presentCount = 0;
  let absentCount = 0;
  let lateCount = 0;

  for (const record of records) {
    if (record.status === "present") presentCount += 1;
    else if (record.status === "absent") absentCount += 1;
    else if (record.status === "late") lateCount += 1;
  }

  const attendancePercentage =
    totalRecords > 0
      ? Number((((presentCount + lateCount) / totalRecords) * 100).toFixed(1))
      : 0;

  return {
    totalRecords,
    presentCount,
    absentCount,
    lateCount,
    attendancePercentage,
  };
};

// FACULTY / ADMIN: MARK OR UPDATE ATTENDANCE FOR A SUBJECT + DATE
export const markAttendance = async (req, res) => {
  try {
    const {
      subjectId,
      practicalId = null,
      date,
      entries,
      allowUpdate = false,
    } = req.body;

    if (!subjectId || !mongoose.Types.ObjectId.isValid(subjectId)) {
      return res.status(400).json({ message: "Valid subject is required" });
    }

    const cleanDate = String(date || "").trim();
    if (!DATE_PATTERN.test(cleanDate)) {
      return res
        .status(400)
        .json({ message: "Valid attendance date (YYYY-MM-DD) is required" });
    }

    if (!Array.isArray(entries) || entries.length === 0) {
      return res.status(400).json({
        message: "At least one student attendance entry is required",
      });
    }

    const subject = await Subject.findById(subjectId);
    if (!subject) {
      return res.status(404).json({ message: "Subject not found" });
    }

    if (
      req.user.role === "faculty" &&
      subject.facultyId?.toString() !== req.user._id.toString()
    ) {
      return res.status(403).json({
        message: "You can mark attendance only for your assigned subjects",
      });
    }

    let resolvedPracticalId = null;
    if (practicalId) {
      if (!mongoose.Types.ObjectId.isValid(practicalId)) {
        return res.status(400).json({ message: "Invalid practical ID" });
      }
      const practical = await Practical.findById(practicalId);
      if (!practical) {
        return res.status(404).json({ message: "Practical not found" });
      }
      if (practical.subjectId?.toString() !== subject._id.toString()) {
        return res.status(400).json({
          message: "Selected practical does not belong to this subject",
        });
      }
      if (
        req.user.role === "faculty" &&
        practical.facultyId?.toString() !== req.user._id.toString()
      ) {
        return res.status(403).json({
          message: "You cannot mark attendance for another faculty's practical",
        });
      }
      resolvedPracticalId = practical._id;
    }

    const seenStudentIds = new Set();
    const normalizedEntries = [];

    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      const studentId = String(entry?.studentId || "").trim();
      const status = String(entry?.status || "").trim().toLowerCase();
      const remarks = String(entry?.remarks || "").trim().slice(0, 300);

      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return res.status(400).json({
          message: `Entry ${i + 1}: Valid student ID is required`,
        });
      }

      if (seenStudentIds.has(studentId)) {
        return res.status(400).json({
          message: "Duplicate student entry found in submission",
        });
      }

      if (!VALID_STATUSES.has(status)) {
        return res.status(400).json({
          message: `Entry ${i + 1}: Attendance status must be present, absent, or late`,
        });
      }

      seenStudentIds.add(studentId);
      normalizedEntries.push({ studentId, status, remarks });
    }

    const studentIds = normalizedEntries.map((item) => item.studentId);
    const validStudents = await User.find({
      _id: { $in: studentIds },
      role: "student",
    }).select("_id");

    if (validStudents.length !== studentIds.length) {
      return res.status(400).json({
        message: "One or more selected students were not found",
      });
    }

    const existingRecords = await Attendance.find({
      subjectId: subject._id,
      date: cleanDate,
      studentId: { $in: studentIds },
    }).select("studentId");

    if (existingRecords.length > 0 && allowUpdate !== true) {
      return res.status(409).json({
        message: `Attendance for ${subject.name} on ${cleanDate} is already saved. Confirm update to modify existing records.`,
        code: "DUPLICATE_ATTENDANCE",
        existingCount: existingRecords.length,
      });
    }

    const facultyOwnerId = subject.facultyId || req.user._id;
    const bulkOps = normalizedEntries.map((item) => ({
      updateOne: {
        filter: {
          studentId: item.studentId,
          subjectId: subject._id,
          date: cleanDate,
        },
        update: {
          $set: {
            practicalId: resolvedPracticalId,
            facultyId: facultyOwnerId,
            markedBy: req.user._id,
            status: item.status,
            remarks: item.remarks,
          },
        },
        upsert: true,
      },
    }));

    const bulkResult = await Attendance.bulkWrite(bulkOps);

    const savedRecords = await Attendance.find({
      subjectId: subject._id,
      date: cleanDate,
    })
      .populate("studentId", "name email enrollmentNumber department")
      .populate("subjectId", "name subjectCode semester department")
      .populate("practicalId", "title")
      .populate("markedBy", "name role")
      .sort({ updatedAt: -1 });

    return res.status(existingRecords.length > 0 ? 200 : 201).json({
      message:
        existingRecords.length > 0
          ? "Attendance updated successfully."
          : "Attendance saved successfully.",
      savedCount: savedRecords.length,
      createdCount: bulkResult.upsertedCount || 0,
      updatedCount: bulkResult.modifiedCount || 0,
      records: savedRecords,
      summary: computeSummary(savedRecords),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        message: "Duplicate attendance record exists for this student, subject, and date.",
      });
    }
    return res.status(500).json({ message: error.message });
  }
};

// FACULTY / ADMIN: VIEW ATTENDANCE RECORDS (SCOPED BY ROLE)
export const getAttendanceRecords = async (req, res) => {
  try {
    const { subjectId, date, practicalId, studentId } = req.query;
    const filter = {};

    if (date) {
      const cleanDate = String(date).trim();
      if (!DATE_PATTERN.test(cleanDate)) {
        return res
          .status(400)
          .json({ message: "Date filter must use YYYY-MM-DD format" });
      }
      filter.date = cleanDate;
    }

    if (practicalId) {
      if (!mongoose.Types.ObjectId.isValid(practicalId)) {
        return res.status(400).json({ message: "Invalid practical ID" });
      }
      filter.practicalId = practicalId;
    }

    if (studentId) {
      if (!mongoose.Types.ObjectId.isValid(studentId)) {
        return res.status(400).json({ message: "Invalid student ID" });
      }
      filter.studentId = studentId;
    }

    if (req.user.role === "faculty") {
      const mySubjects = await Subject.find({ facultyId: req.user._id }).select("_id");
      const mySubjectIdStrings = new Set(mySubjects.map((s) => s._id.toString()));

      if (subjectId) {
        if (!mongoose.Types.ObjectId.isValid(subjectId)) {
          return res.status(400).json({ message: "Invalid subject ID" });
        }
        if (!mySubjectIdStrings.has(String(subjectId))) {
          return res.status(403).json({
            message: "You can view attendance only for your assigned subjects",
          });
        }
        filter.subjectId = subjectId;
      } else {
        filter.subjectId = { $in: mySubjects.map((s) => s._id) };
      }
    } else if (subjectId) {
      if (!mongoose.Types.ObjectId.isValid(subjectId)) {
        return res.status(400).json({ message: "Invalid subject ID" });
      }
      filter.subjectId = subjectId;
    }

    const records = await Attendance.find(filter)
      .populate("studentId", "name email enrollmentNumber department profilePhoto")
      .populate("subjectId", "name subjectCode semester department")
      .populate("practicalId", "title")
      .populate("markedBy", "name role")
      .sort({ date: -1, updatedAt: -1 })
      .limit(400);

    return res.status(200).json({
      count: records.length,
      records,
      summary: computeSummary(records),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// STUDENT: VIEW OWN ATTENDANCE RECORDS ONLY
export const getMyAttendance = async (req, res) => {
  try {
    const { subjectId, date } = req.query;
    const filter = { studentId: req.user._id };

    if (subjectId) {
      if (!mongoose.Types.ObjectId.isValid(subjectId)) {
        return res.status(400).json({ message: "Invalid subject ID" });
      }
      filter.subjectId = subjectId;
    }

    if (date) {
      const cleanDate = String(date).trim();
      if (!DATE_PATTERN.test(cleanDate)) {
        return res
          .status(400)
          .json({ message: "Date filter must use YYYY-MM-DD format" });
      }
      filter.date = cleanDate;
    }

    const records = await Attendance.find(filter)
      .populate("subjectId", "name subjectCode semester department")
      .populate("practicalId", "title")
      .populate("facultyId", "name department")
      .sort({ date: -1, updatedAt: -1 })
      .limit(250);

    return res.status(200).json({
      count: records.length,
      records,
      summary: computeSummary(records),
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
