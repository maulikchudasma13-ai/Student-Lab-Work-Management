import express from "express";
import {
  register,
  login,
  getCurrentProfile,
  updateCurrentProfile,
} from "../controllers/authController.js";
import { protect } from "../middleware/authMiddleware.js";

const router = express.Router();

router.post("/register", register);
router.post("/login", login);
router.get("/me", protect, getCurrentProfile);
router.patch("/profile", protect, updateCurrentProfile);

export default router;