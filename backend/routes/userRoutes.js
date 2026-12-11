
import express from "express";

import {
  createFaculty,
  createStudent,
  getAllUsers,
  getStudents,
  updateFaculty,
  deleteFaculty,
  updateStudent,
  deleteStudent,
  getAuthorizedStudentPhotos,
  getUserProfileById,
  uploadMyProfilePhoto,
  uploadUserProfilePhotoById,
  deleteMyProfilePhoto,
  deleteUserProfilePhotoById,
  serveProfilePhotoAsset,
  getPhotoStorageStatus,
} from "../controllers/userController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";
import { handleProfilePhotoUpload } from "../middleware/profilePhotoMiddleware.js";

const router = express.Router();

// Public binary image asset endpoint (non-enumerable ObjectId, zero PII)
router.get("/profile/photo/asset/:fileId", serveProfilePhotoAsset);

router.use(protect);

// Current storage provider status (boolean/provider name only, no secrets)
router.get("/profile/photo/status", getPhotoStorageStatus);

// Logged-in user: Upload or delete own profile photo (All authenticated roles)
router.post(
  "/profile/photo",
  handleProfilePhotoUpload,
  uploadMyProfilePhoto
);
router.delete("/profile/photo", deleteMyProfilePhoto);

// Authorized class/subject student profile photos (Faculty scoped / Admin full)
router.get(
  "/authorized-students/photos",
  authorizeRoles("admin", "faculty"),
  getAuthorizedStudentPhotos
);

// Authorized profile view & managed photo endpoints (Strict ownership & Admin checks)
router.get("/:id/profile", getUserProfileById);
router.put(
  "/:id/profile/photo",
  handleProfilePhotoUpload,
  uploadUserProfilePhotoById
);
router.delete("/:id/profile/photo", deleteUserProfilePhotoById);

// Admin and Faculty can view and create students
router.get(
  "/students",
  authorizeRoles("admin", "faculty"),
  getStudents
);

router.post(
  "/students",
  authorizeRoles("admin", "faculty"),
  createStudent
);

// Admin: Faculty Management
router.post(
  "/faculty",
  authorizeRoles("admin"),
  createFaculty
);

router.patch(
  "/faculty/:id",
  authorizeRoles("admin"),
  updateFaculty
);

router.delete(
  "/faculty/:id",
  authorizeRoles("admin"),
  deleteFaculty
);

// Admin: Student Management
router.patch(
  "/students/:id",
  authorizeRoles("admin"),
  updateStudent
);

router.delete(
  "/students/:id",
  authorizeRoles("admin"),
  deleteStudent
);

// Admin: All Users
router.get(
  "/",
  authorizeRoles("admin"),
  getAllUsers
);

export default router;
