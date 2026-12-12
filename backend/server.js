import { envLoadStatus } from "./config/env.js";
import express from "express";
import cors from "cors";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import subjectRoutes from "./routes/subjectRoutes.js";
import practicalRoutes from "./routes/practicalRoutes.js";
import submissionRoutes from "./routes/submissionRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import attendanceRoutes from "./routes/attendanceRoutes.js";
import learningRoutes from "./routes/learningRoutes.js";
import feedbackRoutes from "./routes/feedbackRoutes.js";
import { getOpenRouterConfig } from "./services/openRouterService.js";

const app = express();
app.set("trust proxy", 1);

const normalizeOrigin = (value) =>
  String(value || "")
    .trim()
    .replace(/\/+$/, "");

const configuredOrigins = [
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",") : []),
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : []),
  "https://student-lab-frontend.onrender.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://10.49.84.112:5173",
  "http://10.49.84.112:5174",
]
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set(configuredOrigins);

// CORS Configuration
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      const normalized = normalizeOrigin(origin);
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      return callback(new Error("Origin not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: "2mb" }));

// API Health Check
app.get("/", (req, res) => {
  res.send("Student Lab Work Management API is Running!");
});

app.get("/api/health", (_req, res) => {
  res.status(200).json({
    status: "ok",
    uptimeSeconds: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Authentication API
app.use("/api/auth", authRoutes);

// Subject Management API
app.use("/api/subjects", subjectRoutes);

// Practical Management API
app.use("/api/practicals", practicalRoutes);

// Submission Management API
app.use("/api/submissions", submissionRoutes);

// User Management API
app.use("/api/users", userRoutes);

// Notification Management API
app.use("/api/notifications", notificationRoutes);

// Online MCQ Quiz API
app.use("/api/quizzes", quizRoutes);

// AI Study Assistant API (OpenRouter + PDF Materials + Persistent Chat)
app.use("/api/ai", aiRoutes);

// Quick Attendance API
app.use("/api/attendance", attendanceRoutes);

// Syllabus Learning & Reading Tracking API
app.use("/api/learning", learningRoutes);

// Monthly Student Feedback Forms & Responses API
app.use("/api/feedback", feedbackRoutes);

// 404 handler for unknown API routes
app.use("/api", (_req, res) => {
  res.status(404).json({ message: "API endpoint not found" });
});

// Global Express JSON error handler
app.use((err, _req, res, _next) => {
  if (err?.type === "entity.parse.failed") {
    return res.status(400).json({ message: "Invalid JSON request body" });
  }
  if (err?.name === "MulterError") {
    return res.status(400).json({ message: err.message || "File upload error" });
  }
  if (err?.message === "Origin not allowed by CORS") {
    return res.status(403).json({ message: err.message });
  }
  const status = err?.statusCode || err?.status || 500;
  return res.status(status).json({
    message: status >= 500 ? "Internal server error" : err?.message || "Request failed",
  });
});

const startServer = async () => {
  try {
    const aiConfig = getOpenRouterConfig();
    console.log(
      `[Startup] backend/.env loaded=${envLoadStatus.loaded} (${envLoadStatus.path})`
    );
    console.log(
      `[Startup] OpenRouter configured: OPENROUTER_API_KEY=${aiConfig.hasApiKey}, OPENROUTER_MODEL=${aiConfig.hasModel} (${aiConfig.hasModel ? aiConfig.model : "unset"})`
    );

    await connectDB();

    app.listen(process.env.PORT || 5000, "0.0.0.0", () => {
      console.log(`Server running on port ${process.env.PORT || 5000}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
