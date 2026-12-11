import express from "express";
import {
  getAttendanceRecords,
  getMyAttendance,
  markAttendance,
} from "../controllers/attendanceController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// Student: View only own attendance records
router.get("/mine", authorizeRoles("student"), getMyAttendance);

// Faculty / Admin: View attendance records scoped by permission
router.get("/", authorizeRoles("faculty", "admin"), getAttendanceRecords);

// Faculty / Admin: Mark or update attendance for a subject and date
router.post("/mark", authorizeRoles("faculty", "admin"), markAttendance);

export default router;
