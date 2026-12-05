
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
} from "../controllers/userController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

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
