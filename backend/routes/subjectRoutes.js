import express from "express";

import {
  createSubject,
  getSubjects,
  updateSubject,
  deleteSubject,
} from "../controllers/subjectController.js";

import {
  protect,
  authorizeRoles,
} from "../middleware/authMiddleware.js";

const router = express.Router();

router.use(protect);

router.post(
  "/",
  authorizeRoles("admin", "faculty"),
  createSubject
);

router.get("/", getSubjects);

router.patch(
  "/:id",
  authorizeRoles("admin"),
  updateSubject
);

router.delete(
  "/:id",
  authorizeRoles("admin"),
  deleteSubject
);

export default router;
