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

const normalizeOrigin = (value) => {
  const cleaned = String(value || "")
    .trim()
    .replace(/^["']|["']$/g, "")
    .replace(/\/+$/, "");

  if (!cleaned) return "";

  try {
    const parsed = new URL(cleaned);
    return `${parsed.protocol}//${parsed.host}`.toLowerCase();
  } catch {
    return cleaned.toLowerCase();
  }
};

const LOCAL_DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i;

const configuredOrigins = [
  ...(process.env.CLIENT_URL ? process.env.CLIENT_URL.split(",") : []),
  ...(process.env.FRONTEND_URL ? process.env.FRONTEND_URL.split(",") : []),
  ...(process.env.CORS_ORIGINS ? process.env.CORS_ORIGINS.split(",") : []),
  "https://student-lab-frontend.onrender.com",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:5174",
  "http://127.0.0.1:5174",
  "http://localhost:4173",
  "http://127.0.0.1:4173",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://10.49.84.112:5173",
  "http://10.49.84.112:5174",
]
  .map(normalizeOrigin)
  .filter(Boolean);

const allowedOrigins = new Set(configuredOrigins);

const isAllowedOrigin = (origin) => {
  const normalized = normalizeOrigin(origin);
  if (!normalized) return false;
  return allowedOrigins.has(normalized) || LOCAL_DEV_ORIGIN_RE.test(normalized);
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    if (isAllowedOrigin(origin)) {
      return callback(null, true);
    }
    return callback(new Error("Origin not allowed by CORS"));
  },
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: [
    "Content-Type",
    "Authorization",
    "Accept",
    "X-Requested-With",
    "Cache-Control",
  ],
  exposedHeaders: ["Content-Disposition"],
  credentials: true,
  optionsSuccessStatus: 200,
};

// CORS Configuration (registered before all routes, including OPTIONS preflight)
app.use(cors(corsOptions));
app.options("/{*splat}", cors(corsOptions));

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
app.use("/api", (req, res) => {
  console.warn(`[API 404] ${req.method} ${req.originalUrl}`);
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

    const port = process.env.PORT || 5000;
    const server = app.listen(port, "0.0.0.0", () => {
      console.log(`Server running on port ${port}`);
    });

    // Exceed Render/Cloudflare upstream keep-alive (60s) to prevent race-condition ERR_CONNECTION_CLOSED
    server.keepAliveTimeout = 65 * 1000;
    server.headersTimeout = 66 * 1000;
    server.requestTimeout = 120 * 1000;

    const gracefulShutdown = (signal) => {
      console.log(`[Shutdown] Received ${signal}, draining active HTTP connections...`);
      server.close(() => {
        process.exit(0);
      });
    };

    process.once("SIGTERM", () => gracefulShutdown("SIGTERM"));
    process.once("SIGINT", () => gracefulShutdown("SIGINT"));
  } catch (error) {
    console.error("Server startup failed:", error.message);
    process.exit(1);
  }
};

startServer();
