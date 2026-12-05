import express from "express";

import {
  createPractical,
  getPracticals,
  updatePractical,
  deletePractical,
} from "../controllers/practicalController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

// Create Practical
router.post(
  "/",
  authorizeRoles("admin", "faculty"),
  createPractical
);

// View Practicals
router.get("/", getPracticals);

// Update Practical
router.put(
  "/:id",
  authorizeRoles("admin", "faculty"),
  updatePractical
);

// Delete Practical
router.delete(
  "/:id",
  authorizeRoles("admin", "faculty"),
  deletePractical
);

export default router;