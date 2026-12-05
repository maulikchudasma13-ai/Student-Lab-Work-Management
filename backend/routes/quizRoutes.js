import express from "express";

import {
  createQuiz,
  getQuizzes,
  updateQuizStatus,
  startQuiz,
  submitQuiz,
  getMyQuizAttempts,
  getQuizAttempts,
  getAllQuizAttempts,
  saveQuizProgress,
  verifyCertificate,
} from "../controllers/quizController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

// ==========================================
// PUBLIC: VERIFY MCQ CERTIFICATE
// Must be registered BEFORE router.use(protect).
// QR scans can verify certificates without login.
// ==========================================
router.get(
  "/certificates/verify/:attemptId",
  verifyCertificate
);

// Every route below this point requires authentication.
router.use(protect);

// ADMIN / FACULTY: CREATE QUIZ
router.post(
  "/",
  authorizeRoles("admin", "faculty"),
  createQuiz
);

// ALL ROLES: VIEW QUIZZES
router.get(
  "/",
  authorizeRoles("admin", "faculty", "student"),
  getQuizzes
);

// STUDENT: VIEW MY QUIZ HISTORY
router.get(
  "/history",
  authorizeRoles("student"),
  getMyQuizAttempts
);

// ADMIN: VIEW ALL MCQ HISTORY
router.get(
  "/admin/history",
  authorizeRoles("admin"),
  getAllQuizAttempts
);

// STUDENT: START QUIZ
router.post(
  "/:id/start",
  authorizeRoles("student"),
  startQuiz
);

// STUDENT: SAVE QUIZ PROGRESS
router.patch(
  "/attempts/:attemptId/progress",
  authorizeRoles("student"),
  saveQuizProgress
);

// STUDENT: SUBMIT QUIZ
router.post(
  "/attempts/:attemptId/submit",
  authorizeRoles("student"),
  submitQuiz
);

// FACULTY / ADMIN: VIEW ONE QUIZ RESULTS
router.get(
  "/:id/results",
  authorizeRoles("admin", "faculty"),
  getQuizAttempts
);

// FACULTY / ADMIN: UPDATE QUIZ STATUS
router.patch(
  "/:id/status",
  authorizeRoles("admin", "faculty"),
  updateQuizStatus
);

export default router;
