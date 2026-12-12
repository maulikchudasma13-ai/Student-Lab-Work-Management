import express from "express";
import { authorizeRoles, protect } from "../middleware/authMiddleware.js";
import {
  createFeedbackForm,
  deleteFeedbackForm,
  getAdminFeedbackForms,
  getFacultyFeedbackFormResponses,
  getFacultyFeedbackForms,
  getFeedbackFormResponses,
  getStudentFeedbackForm,
  publishOrUpdateFeedbackForm,
  submitStudentFeedback,
} from "../controllers/feedbackController.js";

const router = express.Router();

// Admin feedback form management routes
router.post("/forms", protect, authorizeRoles("admin"), createFeedbackForm);
router.get("/forms", protect, authorizeRoles("admin"), getAdminFeedbackForms);
router.patch(
  "/forms/:formId/publish",
  protect,
  authorizeRoles("admin"),
  publishOrUpdateFeedbackForm
);
router.get(
  "/forms/:formId/responses",
  protect,
  authorizeRoles("admin"),
  getFeedbackFormResponses
);
router.delete("/forms/:formId", protect, authorizeRoles("admin"), deleteFeedbackForm);

// Faculty feedback results routes (strictly scoped to req.user._id)
router.get(
  "/faculty/forms",
  protect,
  authorizeRoles("faculty"),
  getFacultyFeedbackForms
);
router.get(
  "/faculty/forms/:formId/responses",
  protect,
  authorizeRoles("faculty"),
  getFacultyFeedbackFormResponses
);

// Student direct notification feedback access routes
router.get("/student/:formId", protect, authorizeRoles("student"), getStudentFeedbackForm);
router.post(
  "/student/:formId/submit",
  protect,
  authorizeRoles("student"),
  submitStudentFeedback
);

export default router;
