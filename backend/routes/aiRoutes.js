import express from "express";
import rateLimit from "express-rate-limit";
import { protect, authorizeRoles } from "../middleware/authMiddleware.js";
import aiUpload from "../middleware/aiUploadMiddleware.js";
import {
  chatWithAI,
  deleteConversation,
  deleteMaterial,
  getAIStatus,
  getConversation,
  listConversations,
  listMaterials,
  uploadMaterial,
} from "../controllers/aiController.js";

const router = express.Router();

const aiChatLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 30,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || "anonymous"),
  message: {
    code: "RATE_LIMIT_EXCEEDED",
    message: "Too many AI requests in a short period. Please wait a few minutes and try again.",
  },
});

const aiUploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  keyGenerator: (req) => String(req.user?._id || "anonymous"),
  message: {
    code: "UPLOAD_RATE_LIMIT_EXCEEDED",
    message: "Too many study PDF uploads. Please try again shortly.",
  },
});

router.use(protect, authorizeRoles("student", "faculty"));

router.get("/status", getAIStatus);
router.get("/conversations", listConversations);
router.get("/conversations/:id", getConversation);
router.delete("/conversations/:id", deleteConversation);

router.post("/chat", aiChatLimiter, chatWithAI);

router.get("/materials", listMaterials);
router.post(
  "/materials/upload",
  aiUploadLimiter,
  (req, res, next) => {
    aiUpload.single("file")(req, res, (err) => {
      if (err) {
        return res.status(400).json({ message: err.message || "PDF upload error" });
      }
      return next();
    });
  },
  uploadMaterial
);
router.delete("/materials/:id", deleteMaterial);

export default router;
