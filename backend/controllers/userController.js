
import mongoose from "mongoose";
import User from "../models/User.js";
import Subject from "../models/Subject.js";
import Practical from "../models/Practical.js";
import Submission from "../models/Submission.js";
import Quiz from "../models/Quiz.js";
import Attendance from "../models/Attendance.js";
import Syllabus from "../models/Syllabus.js";
import ModuleProgress from "../models/ModuleProgress.js";
import ReadingSession from "../models/ReadingSession.js";
import FeedbackForm from "../models/FeedbackForm.js";
import FeedbackResponse from "../models/FeedbackResponse.js";
import Notification from "../models/Notification.js";
import bcrypt from "bcryptjs";
import {
  deleteProfilePhotoAsset,
  getGridFsPhotoFile,
  getProfilePhotoStorageInfo,
  uploadProfilePhotoAsset,
  validateAndOptimizeProfilePhoto,
} from "../services/profilePhotoStorage.js";

// Shared user account creation helper for faculty and student roles
const createManagedUser = async ({
  name,
  email,
  password,
  role,
  department,
  enrollmentNumber,
}) => {
  if (!name?.trim() || !email?.trim() || !password) {
    return { status: 400, message: "Name, email and password are required" };
  }

  if (password.length < 6) {
    return {
      status: 400,
      message: "Password must contain at least 6 characters",
    };
  }

  const normalizedEmail = email.trim().toLowerCase();
  const existingUser = await User.findOne({ email: normalizedEmail });

  if (existingUser) {
    return { status: 409, message: "Email already exists" };
  }

  const hashedPassword = await bcrypt.hash(password, 10);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    password: hashedPassword,
    role,
    department: department?.trim() || "",
    ...(enrollmentNumber !== undefined
      ? { enrollmentNumber: enrollmentNumber.trim() }
      : {}),
  });

  return { user };
};

// CREATE FACULTY
export const createFaculty = async (req, res) => {
  try {
    const { name, email, password, department } = req.body;

    if (!name?.trim() || !email?.trim() || !password || !department?.trim()) {
      return res.status(400).json({ message: "All fields are required" });
    }

    const result = await createManagedUser({
      name,
      email,
      password,
      role: "faculty",
      department,
    });

    if (!result.user) {
      return res.status(result.status).json({ message: result.message });
    }

    const faculty = result.user;

    res.status(201).json({
      message: "Faculty created successfully",
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        department: faculty.department,
        role: faculty.role,
        profilePhoto: faculty.profilePhoto || "",
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// CREATE STUDENT (ADMIN & FACULTY)
export const createStudent = async (req, res) => {
  try {
    const { name, email, password, enrollmentNumber, department } = req.body;

    const result = await createManagedUser({
      name,
      email,
      password,
      role: "student",
      department,
      enrollmentNumber,
    });

    if (!result.user) {
      return res.status(result.status).json({ message: result.message });
    }

    const student = result.user;

    res.status(201).json({
      message: "Student created successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber || "",
        department: student.department || "",
        role: student.role,
        profilePhoto: student.profilePhoto || "",
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL USERS
export const getAllUsers = async (req, res) => {
  try {
    const filter = {};

    if (req.query.role) {
      if (!["admin", "faculty", "student"].includes(req.query.role)) {
        return res.status(400).json({ message: "Invalid user role" });
      }

      filter.role = req.query.role;
    }

    const users = await User.find(filter)
      .select("-password -profilePhotoPublicId")
      .sort({ createdAt: -1 });

    res.status(200).json({
      count: users.length,
      users,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// GET ALL STUDENTS
export const getStudents = async (req, res) => {
  try {
    const students = await User.find({ role: "student" })
      .select("name email enrollmentNumber department")
      .sort({ name: 1 });

    res.status(200).json({
      count: students.length,
      students,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE FACULTY
export const updateFaculty = async (req, res) => {
  try {
    const { id } = req.params;
    const { name, email, department, password } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid faculty ID" });
    }

    const faculty = await User.findOne({ _id: id, role: "faculty" });

    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ message: "Name cannot be empty" });
      }
      faculty.name = name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return res.status(400).json({ message: "Email cannot be empty" });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: id },
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email already belongs to another user",
        });
      }

      faculty.email = normalizedEmail;
    }

    if (department !== undefined) {
      if (!department.trim()) {
        return res.status(400).json({
          message: "Department cannot be empty",
        });
      }
      faculty.department = department.trim();
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({
          message: "Password must contain at least 6 characters",
        });
      }
      faculty.password = await bcrypt.hash(password, 10);
    }

    await faculty.save();

    res.status(200).json({
      message: "Faculty updated successfully",
      faculty: {
        id: faculty._id,
        name: faculty.name,
        email: faculty.email,
        department: faculty.department,
        role: faculty.role,
        profilePhoto: faculty.profilePhoto || "",
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE FACULTY
export const deleteFaculty = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid faculty ID" });
    }

    const faculty = await User.findOne({ _id: id, role: "faculty" });

    if (!faculty) {
      return res.status(404).json({ message: "Faculty not found" });
    }

    const [subjectCount, practicalCount, feedbackFormCount] = await Promise.all([
      Subject.countDocuments({ facultyId: id }),
      Practical.countDocuments({ facultyId: id }),
      FeedbackForm.countDocuments({ facultyId: id }),
    ]);

    if (subjectCount > 0 || practicalCount > 0 || feedbackFormCount > 0) {
      return res.status(409).json({
        message:
          "This faculty has assigned subjects, practicals, or feedback forms. Reassign or remove them before deleting.",
      });
    }

    const oldPhotoPublicId = faculty.profilePhotoPublicId;
    await User.deleteOne({ _id: id, role: "faculty" });
    await deleteProfilePhotoAsset(oldPhotoPublicId);

    res.status(200).json({ message: "Faculty deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// UPDATE STUDENT
export const updateStudent = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      email,
      enrollmentNumber,
      department,
      password,
    } = req.body;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    const student = await User.findOne({ _id: id, role: "student" });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    if (name !== undefined) {
      if (!name.trim()) {
        return res.status(400).json({ message: "Name cannot be empty" });
      }
      student.name = name.trim();
    }

    if (email !== undefined) {
      if (!email.trim()) {
        return res.status(400).json({ message: "Email cannot be empty" });
      }

      const normalizedEmail = email.trim().toLowerCase();

      const existingUser = await User.findOne({
        email: normalizedEmail,
        _id: { $ne: id },
      });

      if (existingUser) {
        return res.status(409).json({
          message: "Email already belongs to another user",
        });
      }

      student.email = normalizedEmail;
    }

    if (enrollmentNumber !== undefined) {
      student.enrollmentNumber = enrollmentNumber.trim();
    }

    if (department !== undefined) {
      student.department = department.trim();
    }

    if (password) {
      if (password.length < 6) {
        return res.status(400).json({
          message: "Password must contain at least 6 characters",
        });
      }

      student.password = await bcrypt.hash(password, 10);
    }

    await student.save();

    res.status(200).json({
      message: "Student updated successfully",
      student: {
        id: student._id,
        name: student.name,
        email: student.email,
        enrollmentNumber: student.enrollmentNumber,
        department: student.department,
        role: student.role,
        profilePhoto: student.profilePhoto || "",
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// DELETE STUDENT
export const deleteStudent = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({ message: "Invalid student ID" });
    }

    const student = await User.findOne({ _id: id, role: "student" });

    if (!student) {
      return res.status(404).json({ message: "Student not found" });
    }

    // Preserve academic submission history
    const submissionCount = await Submission.countDocuments({
      studentId: id,
    });

    if (submissionCount > 0) {
      return res.status(409).json({
        message:
          "This student has submission records. Student cannot be deleted because academic history must be preserved.",
      });
    }

    // Remove student from assignments and clean up learning, feedback & notification records
    await Promise.all([
      Practical.updateMany(
        { assignedStudents: id },
        { $pull: { assignedStudents: id } }
      ),
      Syllabus.updateMany(
        { assignedStudents: id },
        { $pull: { assignedStudents: id } }
      ),
      FeedbackForm.updateMany(
        { $or: [{ assignedStudents: id }, { notifiedStudentIds: id }] },
        { $pull: { assignedStudents: id, notifiedStudentIds: id } }
      ),
      FeedbackResponse.deleteMany({ studentId: id }),
      Notification.deleteMany({ recipient: id }),
      ModuleProgress.deleteMany({ studentId: id }),
      ReadingSession.deleteMany({ studentId: id }),
    ]);

    const oldPhotoPublicId = student.profilePhotoPublicId;
    await User.deleteOne({ _id: id, role: "student" });
    await deleteProfilePhotoAsset(oldPhotoPublicId);

    res.status(200).json({
      message: "Student deleted successfully",
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// ==========================================
// PROFILE PHOTO HELPERS & CONTROLLERS
// ==========================================
const serializeSafeUserProfile = (doc) => ({
  id: doc._id,
  _id: doc._id,
  name: doc.name,
  email: doc.email,
  role: doc.role,
  enrollmentNumber: doc.enrollmentNumber || "",
  department: doc.department || "",
  profilePhoto: doc.profilePhoto || "",
  createdAt: doc.createdAt,
  updatedAt: doc.updatedAt,
});

/**
 * Determine strictly which student IDs are associated with a Faculty member's
 * assigned subjects, practicals, quizzes, submissions, or attendance records.
 */
const getAuthorizedStudentIdsForFaculty = async (facultyId) => {
  const [
    facultySubjects,
    directPracticals,
    facultyQuizzes,
    facultyAttendance,
    facultySyllabi,
  ] = await Promise.all([
    Subject.find({ facultyId }).select("_id"),
    Practical.find({ facultyId }).select("_id assignedStudents"),
    Quiz.find({ facultyId }).select("assignedStudents"),
    Attendance.find({ facultyId }).select("studentId"),
    Syllabus.find({ facultyId }).select("assignedStudents"),
  ]);

  const subjectIds = facultySubjects.map((sub) => sub._id);
  const [subjectPracticals, subjectSyllabi] = await Promise.all([
    subjectIds.length
      ? Practical.find({ subjectId: { $in: subjectIds } }).select(
          "_id assignedStudents"
        )
      : [],
    subjectIds.length
      ? Syllabus.find({ subjectId: { $in: subjectIds } }).select("assignedStudents")
      : [],
  ]);

  const allPracticals = [...directPracticals, ...subjectPracticals];
  const allSyllabi = [...facultySyllabi, ...subjectSyllabi];
  const practicalIds = [
    ...new Set(allPracticals.map((p) => String(p._id))),
  ];

  const [submissions, subjectAttendance] = await Promise.all([
    practicalIds.length
      ? Submission.find({ practicalId: { $in: practicalIds } }).select("studentId")
      : [],
    subjectIds.length
      ? Attendance.find({ subjectId: { $in: subjectIds } }).select("studentId")
      : [],
  ]);

  const allowedIds = new Set();

  for (const p of allPracticals) {
    for (const sId of p.assignedStudents || []) {
      allowedIds.add(String(sId));
    }
  }
  for (const q of facultyQuizzes) {
    for (const sId of q.assignedStudents || []) {
      allowedIds.add(String(sId));
    }
  }
  for (const syl of allSyllabi) {
    for (const sId of syl.assignedStudents || []) {
      allowedIds.add(String(sId));
    }
  }
  for (const sub of submissions) {
    if (sub.studentId) allowedIds.add(String(sub.studentId));
  }
  for (const att of [...facultyAttendance, ...subjectAttendance]) {
    if (att.studentId) allowedIds.add(String(att.studentId));
  }

  return allowedIds;
};

const replaceUserProfilePhoto = async (targetUser, req, res) => {
  if (!req.file?.buffer || req.file.size === 0) {
    return res.status(400).json({
      message: "Please select a valid JPG, JPEG, PNG, or WEBP image file.",
    });
  }

  const optimized = await validateAndOptimizeProfilePhoto(req.file.buffer);
  const uploaded = await uploadProfilePhotoAsset({
    buffer: optimized.buffer,
    contentType: optimized.contentType,
    userId: targetUser._id,
  });

  const previousPublicId = targetUser.profilePhotoPublicId || "";
  targetUser.profilePhoto = uploaded.url;
  targetUser.profilePhotoPublicId = uploaded.publicId;
  await targetUser.save();

  if (previousPublicId && previousPublicId !== uploaded.publicId) {
    await deleteProfilePhotoAsset(previousPublicId);
  }

  return res.status(200).json({
    message: "Profile photo updated successfully.",
    profilePhoto: targetUser.profilePhoto,
    storageProvider: uploaded.provider,
    user: serializeSafeUserProfile(targetUser),
  });
};

const removeTargetUserProfilePhoto = async (targetUser, res) => {
  const previousPublicId = targetUser.profilePhotoPublicId || "";
  const hadPhoto = Boolean(targetUser.profilePhoto || previousPublicId);

  if (!hadPhoto) {
    return res.status(404).json({
      message: "No profile photo exists for this account.",
    });
  }

  targetUser.profilePhoto = "";
  targetUser.profilePhotoPublicId = "";
  await targetUser.save();

  if (previousPublicId) {
    await deleteProfilePhotoAsset(previousPublicId);
  }

  return res.status(200).json({
    message: "Profile photo deleted successfully.",
    user: serializeSafeUserProfile(targetUser),
  });
};

const canManageTargetPhoto = (requester, targetUser) => {
  if (!requester || !targetUser) return false;
  if (String(requester._id) === String(targetUser._id)) {
    return true;
  }
  // Admin can manage Student and Faculty photos per existing user permissions
  return (
    requester.role === "admin" &&
    ["student", "faculty"].includes(targetUser.role)
  );
};

// STATUS: STORAGE PROVIDER (NO SECRETS EXPOSED)
export const getPhotoStorageStatus = async (_req, res) => {
  return res.status(200).json(getProfilePhotoStorageInfo());
};

// FACULTY / ADMIN: VIEW AUTHORIZED CLASS STUDENT PROFILE PHOTOS ONLY
export const getAuthorizedStudentPhotos = async (req, res) => {
  try {
    if (req.user.role === "admin") {
      const students = await User.find({ role: "student" })
        .select("_id name email enrollmentNumber department profilePhoto")
        .sort({ name: 1 });
      return res.status(200).json({ count: students.length, students });
    }

    if (req.user.role === "faculty") {
      const authorizedIds = await getAuthorizedStudentIdsForFaculty(req.user._id);
      if (authorizedIds.size === 0) {
        return res.status(200).json({ count: 0, students: [] });
      }
      const students = await User.find({
        _id: { $in: Array.from(authorizedIds) },
        role: "student",
      })
        .select("_id name enrollmentNumber department profilePhoto")
        .sort({ name: 1 });
      return res.status(200).json({ count: students.length, students });
    }

    return res.status(403).json({ message: "Access denied" });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// GET AUTHORIZED USER PROFILE DETAILS (INCLUDING PHOTO)
export const getUserProfileById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const target = await User.findById(id).select(
      "_id name email role enrollmentNumber department profilePhoto createdAt updatedAt"
    );
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    const isSelf = String(req.user._id) === String(target._id);

    if (!isSelf) {
      if (req.user.role === "student") {
        return res.status(403).json({
          message: "Students can only view their own profile information.",
        });
      }

      if (req.user.role === "faculty") {
        if (target.role !== "student") {
          return res.status(403).json({
            message: "You are not authorized to access this user profile.",
          });
        }
        const authorizedIds = await getAuthorizedStudentIdsForFaculty(
          req.user._id
        );
        if (!authorizedIds.has(String(target._id))) {
          return res.status(403).json({
            message:
              "You can view profiles only for students in your assigned subjects or practicals.",
          });
        }
      }
    }

    const canManage = canManageTargetPhoto(req.user, target);
    const safeUser = serializeSafeUserProfile(target);
    if (req.user.role === "faculty" && !isSelf) {
      delete safeUser.email;
    }

    return res.status(200).json({
      user: safeUser,
      permissions: {
        isSelf,
        canUploadPhoto: canManage,
        canDeletePhoto: canManage,
      },
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

// LOGGED-IN USER: UPLOAD / REPLACE OWN PROFILE PHOTO
export const uploadMyProfilePhoto = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id);
    if (!currentUser) {
      return res.status(404).json({ message: "User not found" });
    }
    return await replaceUserProfilePhoto(currentUser, req, res);
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      message: error.message || "Failed to upload profile photo.",
    });
  }
};

// LOGGED-IN USER: DELETE OWN PROFILE PHOTO
export const deleteMyProfilePhoto = async (req, res) => {
  try {
    const currentUser = await User.findById(req.user._id);
    if (!currentUser) {
      return res.status(404).json({ message: "User not found" });
    }
    return await removeTargetUserProfilePhoto(currentUser, res);
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to delete profile photo.",
    });
  }
};

// SELF OR ADMIN (FOR STUDENT/FACULTY ONLY): UPLOAD / REPLACE USER PHOTO BY ID
export const uploadUserProfilePhotoById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!canManageTargetPhoto(req.user, targetUser)) {
      return res.status(403).json({
        message: "You are not authorized to update this user's profile photo.",
      });
    }

    return await replaceUserProfilePhoto(targetUser, req, res);
  } catch (error) {
    const status = error.statusCode || 500;
    return res.status(status).json({
      message: error.message || "Failed to update profile photo.",
    });
  }
};

// SELF OR ADMIN (FOR STUDENT/FACULTY ONLY): DELETE USER PHOTO BY ID
export const deleteUserProfilePhotoById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    const targetUser = await User.findById(id);
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    if (!canManageTargetPhoto(req.user, targetUser)) {
      return res.status(403).json({
        message: "You are not authorized to delete this user's profile photo.",
      });
    }

    return await removeTargetUserProfilePhoto(targetUser, res);
  } catch (error) {
    return res.status(500).json({
      message: error.message || "Failed to delete profile photo.",
    });
  }
};

// STREAM STORED PROFILE PHOTO ASSET FROM MONGODB GRIDFS
export const serveProfilePhotoAsset = async (req, res) => {
  try {
    const { fileId } = req.params;
    const found = await getGridFsPhotoFile(fileId);
    if (!found) {
      return res.status(404).json({ message: "Profile photo not found" });
    }

    const contentType = found.file?.metadata?.contentType || "image/webp";
    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "public, max-age=86400");

    found.stream.on("error", () => {
      if (!res.headersSent) {
        res.status(404).json({ message: "Unable to read profile photo" });
      }
    });

    return found.stream.pipe(res);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};
