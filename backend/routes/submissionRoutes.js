import express from "express";

import {
  createSubmission,
  getMySubmissions,
  getPracticalSubmissions,
  reviewSubmission,
  downloadSubmissionFile,
} from "../controllers/submissionController.js";

import upload from "../middleware/uploadMiddleware.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// Secure PDF / ZIP Download

// Download PDF or legacy ZIP
router.get(
  "/:id/download/:fileType",
  authorizeRoles("student", "faculty", "admin"),
  downloadSubmissionFile
);

// Download a specific image
router.get(
  "/:id/download/:fileType/:imageIndex",
  authorizeRoles("student", "faculty", "admin"),
  downloadSubmissionFile
);
// Student uploads PDF and Images
router.post(
  "/",
  authorizeRoles("student"),
  (req, res, next) => {
    upload.fields([
      { name: "pdfFile", maxCount: 1 },
      { name: "imageFiles", maxCount: 5 },
    ])(req, res, (err) => {
      if (err) {
        return res.status(400).json({
          message: err.message || "Invalid submission file upload",
        });
      }
      return next();
    });
  },
  createSubmission
);

// Student views own submissions
router.get(
  "/mine",
  authorizeRoles("student"),
  getMySubmissions
);

// Faculty/Admin views practical submissions
router.get(
  "/practical/:practicalId",
  authorizeRoles("faculty", "admin"),
  getPracticalSubmissions
);


// Faculty/Admin reviews submission
router.patch(
  "/:id/review",
  authorizeRoles("faculty", "admin"),
  reviewSubmission
);

export default router;