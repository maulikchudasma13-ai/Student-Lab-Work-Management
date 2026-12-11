import express from "express";
import {
  addModule,
  completeModule,
  createSyllabus,
  deleteModule,
  deleteModulePdf,
  deleteSyllabus,
  endReadingSession,
  getFacultyAdminReadingAnalytics,
  getStudentReadingAnalytics,
  getSyllabusDetail,
  heartbeatReadingSession,
  listSyllabi,
  startModule,
  startReadingSession,
  streamMaterialPdf,
  updateModule,
  updateModulePdf,
  updateSyllabus,
  uploadModulePdf,
} from "../controllers/learningController.js";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";
import { handleLearningPdfUpload } from "../middleware/learningPdfMiddleware.js";

const router = express.Router();

router.use(protect);

// Student & Faculty/Admin analytics
router.get(
  "/analytics/student",
  authorizeRoles("student"),
  getStudentReadingAnalytics
);
router.get(
  "/analytics/overview",
  authorizeRoles("admin", "faculty"),
  getFacultyAdminReadingAnalytics
);

// Syllabi authoring & retrieval
router.get("/syllabi", listSyllabi);
router.post(
  "/syllabi",
  authorizeRoles("admin", "faculty"),
  createSyllabus
);
router.get("/syllabi/:syllabusId", getSyllabusDetail);
router.patch(
  "/syllabi/:syllabusId",
  authorizeRoles("admin", "faculty"),
  updateSyllabus
);
router.delete(
  "/syllabi/:syllabusId",
  authorizeRoles("admin", "faculty"),
  deleteSyllabus
);

// Modules management
router.post(
  "/syllabi/:syllabusId/modules",
  authorizeRoles("admin", "faculty"),
  addModule
);
router.patch(
  "/syllabi/:syllabusId/modules/:moduleId",
  authorizeRoles("admin", "faculty"),
  updateModule
);
router.delete(
  "/syllabi/:syllabusId/modules/:moduleId",
  authorizeRoles("admin", "faculty"),
  deleteModule
);

// Module PDF materials management & authenticated streaming
router.post(
  "/syllabi/:syllabusId/modules/:moduleId/materials",
  authorizeRoles("admin", "faculty"),
  handleLearningPdfUpload,
  uploadModulePdf
);
router.patch(
  "/syllabi/:syllabusId/modules/:moduleId/materials/:materialId",
  authorizeRoles("admin", "faculty"),
  updateModulePdf
);
router.delete(
  "/syllabi/:syllabusId/modules/:moduleId/materials/:materialId",
  authorizeRoles("admin", "faculty"),
  deleteModulePdf
);
router.get(
  "/syllabi/:syllabusId/modules/:moduleId/materials/:materialId/stream",
  streamMaterialPdf
);

// Student module progression
router.post(
  "/syllabi/:syllabusId/modules/:moduleId/start",
  authorizeRoles("student"),
  startModule
);
router.post(
  "/syllabi/:syllabusId/modules/:moduleId/complete",
  authorizeRoles("student"),
  completeModule
);

// Active PDF Reading Session & Anti-Tampering Heartbeat endpoints
router.post(
  "/sessions/start",
  authorizeRoles("student"),
  startReadingSession
);
router.post(
  "/sessions/:sessionToken/heartbeat",
  authorizeRoles("student"),
  heartbeatReadingSession
);
router.post(
  "/sessions/:sessionToken/end",
  authorizeRoles("student"),
  endReadingSession
);

export default router;
