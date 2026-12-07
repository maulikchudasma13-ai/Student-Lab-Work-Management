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
import { getOpenRouterConfig } from "./services/openRouterService.js";

const app = express();

// CORS Configuration
app.use(cors({
  origin: [
    process.env.CLIENT_URL,
    "https://student-lab-frontend.onrender.com",
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:5174",
    "http://127.0.0.1:5174",
    "http://10.49.84.112:5173",
    "http://10.49.84.112:5174",
  ].filter(Boolean),
}));

app.use(express.json());

// API Health Check
app.get("/", (req, res) => {
  res.send("Student Lab Work Management API is Running!");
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
