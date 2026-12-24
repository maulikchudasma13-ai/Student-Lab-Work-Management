
import { useCallback, useEffect, useMemo, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { motion } from "motion/react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { generateMcqCertificate } from "../utils/generateMcqCertificate";
import DashboardHeader from "../components/DashboardHeader";
import AnimatedCounter from "../components/AnimatedCounter";
import HeroBanner from "../components/HeroBanner";
import AIStudyPromoCard from "../components/AIStudyPromoCard";
import DashboardVisualShowcase from "../components/DashboardVisualShowcase";
import PaginationControls from "../components/PaginationControls";
import StudentFlipCard from "../components/StudentFlipCard";
import { MotionCard, MotionModal, TiltStatCard } from "../components/MotionPrimitives";
import QuizReviewBreakdown from "../components/QuizReviewBreakdown";
import ProfilePhotoCard from "../components/ProfilePhotoCard";
import UserAvatar from "../components/UserAvatar";
import { formatHMS, formatReadableDuration } from "../utils/learningTime";
import heroStudentImg from "../assets/backgrounds/hero-student.webp";
import {
  Activity,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Building2,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  FileText,
  GraduationCap,
  ImagePlus,
  LoaderCircle,
  Mail,
  Play,
  RefreshCw,
  Send,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  User as UserIcon,
  X,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

const StudentDashboard = () => {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  // Dashboard Data
  const [subjects, setSubjects] = useState([]);
  const [practicals, setPracticals] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [attendanceSummary, setAttendanceSummary] = useState(null);
  const [assignedSyllabi, setAssignedSyllabi] = useState([]);
  const [learningAnalytics, setLearningAnalytics] = useState(null);
  const [quizHistoryError, setQuizHistoryError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [submissionPage, setSubmissionPage] = useState(1);
  const [subjectCardPage, setSubjectCardPage] = useState(1);

  // Detail Modals (Personal Own Data Only)
  const [selectedSubjectDetail, setSelectedSubjectDetail] = useState(null);
  const [selectedPracticalDetail, setSelectedPracticalDetail] = useState(null);
  const [selectedSubmissionDetail, setSelectedSubmissionDetail] = useState(null);
  const [profileDetailOpen, setProfileDetailOpen] = useState(false);
  const [reviewAttemptDetail, setReviewAttemptDetail] = useState(null);

  // Submission Form
  const [selectedPractical, setSelectedPractical] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [imageFiles, setImageFiles] = useState([]);
  const [imagePreviews, setImagePreviews] = useState([]);

  useEffect(() => {
    const urls = imageFiles.map((file) => ({
      name: file.name,
      sizeLabel: `${(file.size / (1024 * 1024)).toFixed(2)} MB`,
      url: URL.createObjectURL(file),
    }));
    setImagePreviews(urls);
    return () => {
      urls.forEach((item) => URL.revokeObjectURL(item.url));
    };
  }, [imageFiles]);

  const removeSelectedImageAt = (indexToRemove) => {
    setImageFiles((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Messages and Loading
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Load Dashboard Data
  const loadData = useCallback(async () => {
    try {
      setRefreshing(true);
      const [practicalRes, submissionRes] = await Promise.all([
        api.get("/practicals"),
        api.get("/submissions/mine"),
      ]);

      setPracticals(practicalRes.data.practicals || []);
      setSubmissions(submissionRes.data.submissions || []);

      const [
        subjectResult,
        quizListResult,
        historyResult,
        notificationResult,
        attendanceResult,
        syllabiResult,
        learningAnalyticsResult,
      ] = await Promise.allSettled([
        api.get("/subjects"),
        api.get("/quizzes"),
        api.get("/quizzes/history"),
        api.get("/notifications?limit=5"),
        api.get("/attendance/mine"),
        api.get("/learning/syllabi"),
        api.get("/learning/analytics/student"),
      ]);

      if (subjectResult.status === "fulfilled") {
        setSubjects(subjectResult.value.data?.subjects || []);
      }

      if (quizListResult.status === "fulfilled") {
        setQuizzes(quizListResult.value.data?.quizzes || []);
      }

      if (historyResult.status === "fulfilled") {
        setQuizAttempts(historyResult.value.data?.attempts || []);
        setQuizHistoryError("");
      } else {
        setQuizAttempts([]);
        setQuizHistoryError(
          historyResult.reason?.response?.data?.message ||
            "Unable to load your MCQ analytics"
        );
      }

      if (notificationResult.status === "fulfilled") {
        setNotifications(notificationResult.value.data?.notifications || []);
      }

      if (attendanceResult.status === "fulfilled") {
        setAttendanceRecords(attendanceResult.value.data?.records || []);
        setAttendanceSummary(attendanceResult.value.data?.summary || null);
      }

      if (syllabiResult.status === "fulfilled") {
        setAssignedSyllabi(syllabiResult.value.data?.syllabi || []);
      }

      if (learningAnalyticsResult.status === "fulfilled") {
        setLearningAnalytics(learningAnalyticsResult.value.data?.analytics || null);
      }

      setError("");
    } catch (err) {
      const errMsg = err.response?.data?.message || "Unable to load dashboard";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Handle PDF Selection
  const handlePdfChange = (e) => {
    const file = e.target.files?.[0] || null;

    setPdfFile(file);
    setError("");
    setMessage("");
  };

  // Handle Image Selection
  const handleImageChange = (e) => {
    const files = Array.from(e.target.files || []);

    setError("");
    setMessage("");

    if (files.length > 5) {
      setImageFiles([]);
      e.target.value = "";
      setError("Maximum 5 images are allowed");
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png"];

    const invalidFile = files.find(
      (file) => !allowedTypes.includes(file.type)
    );

    if (invalidFile) {
      setImageFiles([]);
      e.target.value = "";
      setError("Only JPG, JPEG and PNG images are allowed");
      return;
    }

    const oversizedFile = files.find(
      (file) => file.size > 5 * 1024 * 1024
    );

    if (oversizedFile) {
      setImageFiles([]);
      e.target.value = "";
      setError("Each image must be smaller than 5 MB");
      return;
    }

    setImageFiles(files);
  };

  // Submit Practical
  const submitPractical = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    // Required Field Validation
    if (
      !selectedPractical ||
      !pdfFile ||
      imageFiles.length === 0
    ) {
      setError(
        "Select a practical and upload PDF and at least one image"
      );
      return;
    }

    // PDF Validation
    if (
      pdfFile.type !== "application/pdf" ||
      !pdfFile.name.toLowerCase().endsWith(".pdf")
    ) {
      setError("Please select a valid PDF file");
      return;
    }

    if (pdfFile.size > 10 * 1024 * 1024) {
      setError("PDF must be smaller than 10 MB");
      return;
    }

    // Image Count Validation
    if (imageFiles.length > 5) {
      setError("Maximum 5 images are allowed");
      return;
    }

    // Image Type Validation
    const allowedTypes = ["image/jpeg", "image/png"];

    if (
      imageFiles.some(
        (file) =>
          !allowedTypes.includes(file.type) ||
          !/\.(jpg|jpeg|png)$/i.test(file.name)
      )
    ) {
      setError("Only JPG, JPEG and PNG images are allowed");
      return;
    }

    // Image Size Validation
    if (
      imageFiles.some(
        (file) => file.size > 5 * 1024 * 1024
      )
    ) {
      setError("Each image must be smaller than 5 MB");
      return;
    }

    // Prepare FormData
    const formData = new FormData();

    formData.append("practicalId", selectedPractical);
    formData.append("pdfFile", pdfFile);

    imageFiles.forEach((file) => {
      formData.append("imageFiles", file);
    });

    setLoading(true);

    try {
      await api.post("/submissions", formData);

      const okMsg = "Submission uploaded successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);

      // Reset Form State
      setSelectedPractical("");
      setPdfFile(null);
      setImageFiles([]);

      e.currentTarget.reset();

      // Refresh Dashboard Data
      await loadData();
    } catch (err) {
      const errMsg = err.response?.data?.message || "Submission failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setLoading(false);
    }
  };


  // ==========================================
  // STUDENT MCQ ANALYTICS (OWN COMPLETED RESULTS)
  // ==========================================
  const completedQuizAttempts = quizAttempts.filter((attempt) =>
    ["submitted", "auto_submitted"].includes(
      String(attempt.status || "").toLowerCase()
    )
  );

  const getAttemptPercentage = (attempt) => {
    if (
      attempt.percentage !== null &&
      attempt.percentage !== undefined &&
      Number.isFinite(Number(attempt.percentage))
    ) {
      return Number(attempt.percentage);
    }

    const score = Number(attempt.score);
    const total = Number(attempt.totalMarks);
    return Number.isFinite(score) && Number.isFinite(total) && total > 0
      ? (score / total) * 100
      : 0;
  };

  const averagePercentage = completedQuizAttempts.length
    ? completedQuizAttempts.reduce(
        (sum, attempt) => sum + getAttemptPercentage(attempt),
        0
      ) / completedQuizAttempts.length
    : 0;

  const highestAttempt = completedQuizAttempts.length
    ? completedQuizAttempts.reduce((best, attempt) =>
        getAttemptPercentage(attempt) > getAttemptPercentage(best)
          ? attempt
          : best
      )
    : null;

  const highestPercentage = highestAttempt
    ? getAttemptPercentage(highestAttempt)
    : 0;

  // The existing Student MCQ result screen uses 50% as its completion threshold.
  const passedAttempts = completedQuizAttempts.filter(
    (attempt) => getAttemptPercentage(attempt) >= 50
  );

  const passPercentage = completedQuizAttempts.length
    ? (passedAttempts.length / completedQuizAttempts.length) * 100
    : 0;

  const subjectTotals = {};
  completedQuizAttempts.forEach((attempt) => {
    const subjectName = attempt.quizId?.subjectId?.name || "Other / Not specified";
    if (!subjectTotals[subjectName]) {
      subjectTotals[subjectName] = { total: 0, count: 0 };
    }
    subjectTotals[subjectName].total += getAttemptPercentage(attempt);
    subjectTotals[subjectName].count += 1;
  });

  const subjectAnalytics = Object.entries(subjectTotals)
    .map(([subject, values]) => ({
      subject,
      average: values.count ? values.total / values.count : 0,
      attempts: values.count,
    }))
    .sort((a, b) => b.average - a.average);

  const monthlyActivity = (() => {
    const now = new Date();
    const months = [];

    for (let offset = 5; offset >= 0; offset -= 1) {
      const date = new Date(now.getFullYear(), now.getMonth() - offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      months.push({
        key,
        label: date.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }),
        count: 0,
      });
    }

    completedQuizAttempts.forEach((attempt) => {
      if (!attempt.submittedAt) return;
      const date = new Date(attempt.submittedAt);
      if (Number.isNaN(date.getTime())) return;
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const month = months.find((item) => item.key === key);
      if (month) month.count += 1;
    });

    return months;
  })();

  const maxMonthlyCount = Math.max(
    1,
    ...monthlyActivity.map((month) => month.count)
  );

  const downloadMyAnalyticsPdf = () => {
    if (!completedQuizAttempts.length) {
      window.alert("No completed MCQ results are available for your analytics report.");
      return;
    }

    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    doc.setTextColor(23, 43, 77);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("My MCQ Performance Report", 14, 17);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Student: ${user?.name || "Student"}`, 14, 25);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, 31);

    autoTable(doc, {
      startY: 38,
      head: [["Analytics", "Value"]],
      body: [
        ["Completed MCQ Tests", String(completedQuizAttempts.length)],
        ["Average Score", `${averagePercentage.toFixed(2)}%`],
        ["Highest Score", `${highestPercentage.toFixed(2)}%`],
        ["Pass Percentage (50% threshold)", `${passPercentage.toFixed(2)}%`],
      ],
      theme: "grid",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 9 },
    });

    let nextY = (doc.lastAutoTable?.finalY || 70) + 9;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Subject-wise Performance", 14, nextY);

    autoTable(doc, {
      startY: nextY + 4,
      head: [["Subject", "Attempts", "Average Score"]],
      body: subjectAnalytics.map((item) => [
        item.subject,
        String(item.attempts),
        `${item.average.toFixed(2)}%`,
      ]),
      theme: "grid",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 8 },
    });

    nextY = (doc.lastAutoTable?.finalY || nextY + 12) + 9;
    if (nextY > 245) {
      doc.addPage();
      nextY = 18;
    }

    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("My Test History", 14, nextY);

    autoTable(doc, {
      startY: nextY + 4,
      head: [["Quiz", "Subject", "Score", "Percentage", "Status", "Submitted At"]],
      body: completedQuizAttempts.map((attempt) => [
        attempt.quizId?.title || "MCQ Test",
        attempt.quizId?.subjectId?.name || "N/A",
        `${attempt.score ?? 0} / ${attempt.totalMarks ?? 0}`,
        `${getAttemptPercentage(attempt).toFixed(2)}%`,
        attempt.status === "auto_submitted" ? "Auto Submitted" : "Submitted",
        attempt.submittedAt
          ? new Date(attempt.submittedAt).toLocaleDateString("en-IN")
          : "N/A",
      ]),
      theme: "grid",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 7, cellPadding: 2, overflow: "linebreak" },
      margin: { left: 10, right: 10 },
    });

    doc.save("My_MCQ_Analytics_Report.pdf");
  };

  const submittedPracticalIds = new Set(
    submissions
      .map((item) => item.practicalId?._id || item.practicalId)
      .filter(Boolean)
      .map((id) => String(id))
  );

  const completedPracticalCount = new Set(
    submissions
      .map((item) => item.practicalId?._id || item.practicalId || item._id)
      .filter(Boolean)
      .map((id) => String(id))
  ).size;

  const pendingWorkPracticals = practicals.filter(
    (item) => !submittedPracticalIds.has(String(item._id))
  );

  const pendingWorkCount = pendingWorkPracticals.length;

  const reviewedSubmissionsCount = submissions.filter(
    (item) => String(item.status || "").toLowerCase() === "reviewed"
  ).length;

  const availableMcqCount = quizzes.filter((quiz) => !quiz.hasAttempted).length;

  const practicalCompletionPercent = practicals.length
    ? Math.min(100, (completedPracticalCount / practicals.length) * 100)
    : 0;

  useEffect(() => {
    setSubmissionPage(1);
  }, [submissions.length]);

  useEffect(() => {
    setSubjectCardPage(1);
  }, [subjects.length]);

  const studentSubjectCards = useMemo(
    () =>
      subjects.map((sub) => {
        const subId = String(sub._id);
        const subAtt = attendanceRecords.filter(
          (r) => String(r.subjectId?._id || r.subjectId) === subId
        );
        const presentOrLate = subAtt.filter(
          (r) => r.status === "present" || r.status === "late"
        ).length;
        const attPct = subAtt.length
          ? `${((presentOrLate / subAtt.length) * 100).toFixed(1)}%`
          : "0%";

        const subPracticalIds = new Set(
          practicals
            .filter((p) => String(p.subjectId?._id || p.subjectId) === subId)
            .map((p) => String(p._id))
        );
        const reviewedSubs = submissions.filter(
          (s) =>
            subPracticalIds.has(String(s.practicalId?._id || s.practicalId)) &&
            String(s.status || "").toLowerCase() === "reviewed" &&
            Number.isFinite(Number(s.marks))
        );
        const practicalText = reviewedSubs.length
          ? `Avg ${(
              reviewedSubs.reduce((acc, s) => acc + Number(s.marks), 0) /
              reviewedSubs.length
            ).toFixed(1)} marks`
          : "No reviewed labs";

        const subQuizIds = new Set(
          quizzes
            .filter((q) => String(q.subjectId?._id || q.subjectId) === subId)
            .map((q) => String(q._id))
        );
        const subQuizzesDone = quizAttempts.filter((a) => {
          const st = String(a?.status || "").toLowerCase();
          return (
            (st === "submitted" || st === "auto_submitted") &&
            a?.submittedAt &&
            subQuizIds.has(String(a.quizId?._id || a.quizId))
          );
        });
        const mcqText = subQuizzesDone.length
          ? `MCQ ${(
              subQuizzesDone.reduce((acc, a) => {
                const total = Number(a.totalMarks || 0);
                const p =
                  a.percentage !== undefined && a.percentage !== null
                    ? Number(a.percentage)
                    : total > 0
                      ? (Number(a.score || 0) / total) * 100
                      : 0;
                return acc + p;
              }, 0) / subQuizzesDone.length
            ).toFixed(1)}% (${subQuizzesDone.length})`
          : "No MCQ scores";

        return {
          subject: sub,
          subId,
          practicalText,
          mcqText,
          attendancePctText: attPct,
          attendanceDetail: `${presentOrLate}/${subAtt.length} sessions`,
        };
      }),
    [subjects, attendanceRecords, practicals, submissions, quizzes, quizAttempts]
  );

  const SUBMISSION_PAGE_SIZE = 8;
  const totalSubmissionPages = Math.max(
    1,
    Math.ceil(submissions.length / SUBMISSION_PAGE_SIZE)
  );
  const safeSubmissionPage = Math.min(submissionPage, totalSubmissionPages);
  const paginatedSubmissions = submissions.slice(
    (safeSubmissionPage - 1) * SUBMISSION_PAGE_SIZE,
    safeSubmissionPage * SUBMISSION_PAGE_SIZE
  );

  const SUBJECT_CARD_SIZE = 6;
  const totalSubjectCardPages = Math.max(
    1,
    Math.ceil(studentSubjectCards.length / SUBJECT_CARD_SIZE)
  );
  const safeSubjectCardPage = Math.min(subjectCardPage, totalSubjectCardPages);
  const paginatedSubjectCards = studentSubjectCards.slice(
    (safeSubjectCardPage - 1) * SUBJECT_CARD_SIZE,
    safeSubjectCardPage * SUBJECT_CARD_SIZE
  );

  const downloadCertificateFromDashboard = async (attempt) => {
    try {
      await generateMcqCertificate({
        attemptId: attempt._id,
        studentName: user?.name || "Student",
        enrollmentNo: user?.enrollmentNumber || "N/A",
        quizTitle: attempt.quizId?.title || "MCQ Assessment",
        subjectName: attempt.quizId?.subjectId?.name || "N/A",
        score: attempt.score,
        totalMarks: attempt.totalMarks,
        percentage: getAttemptPercentage(attempt).toFixed(2),
        submittedAt: attempt.submittedAt,
      });
    } catch (certErr) {
      setError(certErr?.message || "Unable to generate certificate right now.");
    }
  };

  return (
    <div className="dashboard-page">

      {/* HEADER */}
      <DashboardHeader
        role="student"
        title="Student Lab Management"
        subtitle="Student Dashboard"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <HeroBanner
          image={heroStudentImg}
          badge="Smart Student Learning Hub"
          title="Student Dashboard"
          subtitle="Track assigned lab practicals, upload lab PDFs & output screenshots, take timed MCQ tests, download QR certificates, and study smarter with AI."
          actions={
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="hero-primary-btn"
                onClick={() =>
                  navigate(
                    assignedSyllabi[0]?._id
                      ? `/student/learning/${assignedSyllabi[0]._id}`
                      : "/student/learning"
                  )
                }
              >
                Start Learning
              </button>
              <button
                type="button"
                className="hero-ghost-btn"
                onClick={() => navigate("/student/assistant")}
              >
                Ask AI Study Assistant
              </button>
              <button
                type="button"
                className="hero-ghost-btn"
                onClick={() => navigate("/student/quizzes")}
              >
                Online MCQ Tests
              </button>
            </div>
          }
          metrics={[
            { label: "Subjects", value: subjects.length },
            { label: "Pending", value: pendingWorkCount },
            { label: "Completed", value: completedPracticalCount },
            { label: "MCQs Done", value: completedQuizAttempts.length },
          ]}
        />

        {/* DASHBOARD STATISTICS */}
        <div className="dashboard-stats">
          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Enrolled Subjects</p>
              <span className="stat-icon-badge" aria-hidden="true">
                <BookOpen size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={subjects.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Available Practicals</p>
              <span className="stat-icon-badge is-teal" aria-hidden="true">
                <ClipboardList size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={practicals.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Pending Work</p>
              <span className="stat-icon-badge is-amber" aria-hidden="true">
                <Clock3 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={pendingWorkCount} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Completed Work</p>
              <span className="stat-icon-badge is-green" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={completedPracticalCount} /></h3>
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                <span>Completion Progress</span>
                <strong>
                  <AnimatedCounter value={practicalCompletionPercent} decimals={0} suffix="%" duration={0.45} />
                </strong>
              </div>
              <div
                role="progressbar"
                aria-label="Practical completion progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(practicalCompletionPercent)}
                style={{ height: 8, background: "var(--color-border)", borderRadius: 20, overflow: "hidden" }}
              >
                <motion.div
                  initial={{ scaleX: 0 }}
                  whileInView={{ scaleX: 1 }}
                  viewport={{ once: true, amount: "some" }}
                  transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                  style={{
                    width: `${practicalCompletionPercent}%`,
                    height: "100%",
                    background: "linear-gradient(90deg, #4f46e5, #14b8a6)",
                    borderRadius: 20,
                    transformOrigin: "left",
                  }}
                />
              </div>
            </div>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>My Submissions</p>
              <span className="stat-icon-badge is-teal" aria-hidden="true">
                <FileText size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={submissions.length} /></h3>
            <small>{reviewedSubmissionsCount} reviewed</small>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Quiz Performance</p>
              <span className="stat-icon-badge" aria-hidden="true">
                <Trophy size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={averagePercentage} decimals={1} suffix="%" /></h3>
            <small>{completedQuizAttempts.length} MCQ(s) completed</small>
          </TiltStatCard>
        </div>

        {/* QUICK ACTIONS */}
        <MotionCard className="dashboard-card" aria-label="Student Quick Actions">
          <div className="section-title-row">
            <h2>
              <Sparkles size={20} className="section-title-icon" aria-hidden="true" />
              <span>Quick Actions</span>
            </h2>
            <button
              type="button"
              className="view-button"
              onClick={loadData}
              disabled={refreshing}
            >
              <RefreshCw
                size={15}
                className={refreshing ? "working-icon-animation" : ""}
                aria-hidden="true"
              />
              <span>{refreshing ? "Refreshing..." : "Refresh Dashboard"}</span>
            </button>
          </div>
          <div className="quick-shortcuts-grid">
            <a href="#assigned-syllabi" className="shortcut-pill-btn">
              <BookOpen size={15} aria-hidden="true" />
              <span>Start Learning ({assignedSyllabi.length})</span>
            </a>
            <a href="#student-reading-analytics" className="shortcut-pill-btn">
              <Clock3 size={15} aria-hidden="true" />
              <span>
                Reading Time ({learningAnalytics?.totalLearningFormatted || "00:00:00"})
              </span>
            </a>
            <a href="#submit-practical" className="shortcut-pill-btn">
              <Send size={15} aria-hidden="true" />
              <span>Submit Practical</span>
            </a>
            <a href="#available-practicals" className="shortcut-pill-btn">
              <ClipboardList size={15} aria-hidden="true" />
              <span>Available Practicals ({practicals.length})</span>
            </a>
            <a href="#my-attendance" className="shortcut-pill-btn">
              <CalendarDays size={15} aria-hidden="true" />
              <span>
                My Attendance ({attendanceSummary ? `${attendanceSummary.attendancePercentage}%` : "0%"})
              </span>
            </a>
            <a href="#submission-status" className="shortcut-pill-btn">
              <Activity size={15} aria-hidden="true" />
              <span>Submission Status ({submissions.length})</span>
            </a>
            <button
              type="button"
              className="shortcut-pill-btn"
              onClick={() => navigate("/student/quizzes")}
            >
              <Trophy size={15} aria-hidden="true" />
              <span>MCQ Tests ({availableMcqCount} open)</span>
            </button>
            <a href="#earned-certificates" className="shortcut-pill-btn">
              <Award size={15} aria-hidden="true" />
              <span>Certificates ({completedQuizAttempts.length})</span>
            </a>
            <button
              type="button"
              className="shortcut-pill-btn"
              onClick={() => setProfileDetailOpen(true)}
            >
              <UserIcon size={15} aria-hidden="true" />
              <span>My Profile Info</span>
            </button>
            <button
              type="button"
              className="shortcut-pill-btn"
              onClick={() => navigate("/student/assistant")}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>AI Assistant</span>
            </button>
          </div>
        </MotionCard>

        {/* STUDENT PERSONAL PROFILE, PHOTO & DEPARTMENT SNAPSHOT (CLICK TO INSPECT) */}
        <MotionCard className="dashboard-card" aria-label="Student Profile and Photo Management">
          <div className="department-info-banner" style={{ marginBottom: 16 }}>
            <div className="department-info-title">
              <UserAvatar
                src={user?.profilePhoto}
                name={user?.name || "Student"}
                size={48}
                onClick={() => setProfileDetailOpen(true)}
              />
              <div>
                <strong>
                  {user?.name || "Student"} · Department: {user?.department || "General"}
                </strong>
                <small>
                  {user?.email || ""}
                  {user?.enrollmentNumber ? ` · Enrollment: ${user.enrollmentNumber}` : ""}
                </small>
              </div>
            </div>

            <div className="department-info-metrics">
              <span>
                <BookOpen size={14} aria-hidden="true" />
                {subjects.length} Subject(s)
              </span>
              <span>
                <CalendarDays size={14} aria-hidden="true" />
                {attendanceSummary?.attendancePercentage ?? 0}% Attendance
              </span>
              <button
                type="button"
                className="view-button"
                style={{ minHeight: 32, padding: "5px 12px", fontSize: 12 }}
                onClick={() => setProfileDetailOpen(true)}
              >
                <Eye size={13} aria-hidden="true" />
                <span>View My Info</span>
              </button>
              <button
                type="button"
                className="edit-button"
                style={{ minHeight: 32, padding: "5px 12px", fontSize: 12 }}
                onClick={() => navigate("/profile")}
              >
                <span>Edit Profile</span>
              </button>
            </div>
          </div>

          <ProfilePhotoCard
            title="My Student Profile Photo"
            subtitle="Upload, preview before saving, replace, or delete your own profile photo (JPG, JPEG, PNG, WEBP · max 2 MB)."
          />
        </MotionCard>

        {/* ASSIGNED SYLLABI & START LEARNING */}
        <MotionCard id="assigned-syllabi" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <BookOpen size={20} className="section-title-icon" aria-hidden="true" />
                <span>Assigned Course Syllabi ({assignedSyllabi.length})</span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Open sequential learning modules, read PDF materials with active time tracking, and resume from your last viewed page.
              </small>
            </div>
            <span className="submission-section-badge">
              {assignedSyllabi.length} Assigned
            </span>
          </div>

          {assignedSyllabi.length === 0 ? (
            <p className="empty-state">
              No syllabus has been assigned to your account yet. Check back once your faculty publishes course modules.
            </p>
          ) : (
            <div className="slwm-syllabus-grid">
              {assignedSyllabi.map((syl) => {
                const totalMods = syl.summary?.totalModules || 0;
                const doneMods = syl.summary?.completedModules || 0;
                const pct =
                  totalMods > 0 ? Math.round((doneMods / totalMods) * 100) : 0;
                const hasStarted = Boolean(syl.summary?.hasStarted);
                const allCompleted = Boolean(syl.summary?.allCompleted);
                const ctaLabel = hasStarted
                  ? allCompleted
                    ? "Continue / Review"
                    : "Continue Learning"
                  : "Start Learning";

                return (
                  <div key={syl._id} className="slwm-syllabus-card">
                    <div className="slwm-syllabus-card-head">
                      <span className="slwm-role-chip">
                        {syl.subjectId?.subjectCode || "COURSE"}
                      </span>
                      <span className="status-badge reviewed">{pct}% Completed</span>
                    </div>

                    <h3 style={{ margin: "6px 0 4px" }}>{syl.title}</h3>
                    <small style={{ color: "var(--color-muted)", display: "block" }}>
                      {syl.subjectId?.name || "Subject"}
                      {syl.facultyId?.name ? ` · Faculty: ${syl.facultyId.name}` : ""}
                    </small>
                    {syl.description && (
                      <p className="slwm-syllabus-desc">{syl.description}</p>
                    )}

                    <div className="slwm-syllabus-metrics">
                      <span>
                        Modules: <strong>{doneMods}/{totalMods}</strong>
                      </span>
                      <span>
                        Reading: <strong>{syl.summary?.totalActiveReadingFormatted || "00:00:00"}</strong>
                      </span>
                    </div>

                    <div
                      className="slwm-upload-progress-track"
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={pct}
                      aria-label={`${syl.title} completion progress`}
                    >
                      <div
                        className="slwm-upload-progress-fill"
                        style={{ transform: `scaleX(${pct / 100})` }}
                      />
                    </div>

                    <div className="slwm-syllabus-card-actions">
                      <button
                        type="button"
                        className={hasStarted ? "view-button" : "edit-button"}
                        onClick={() => navigate(`/student/learning/${syl._id}`)}
                      >
                        <Play size={14} aria-hidden="true" />
                        <span>{ctaLabel}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </MotionCard>

        {/* STUDENT READING ANALYTICS */}
        <MotionCard id="student-reading-analytics" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Clock3 size={20} className="section-title-icon" aria-hidden="true" />
                <span>My Learning &amp; PDF Reading Analytics</span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Verified active learning time calculated strictly from active reading sessions.
              </small>
            </div>
            {learningAnalytics?.currentModule && (
              <button
                type="button"
                className="view-button"
                onClick={() =>
                  navigate(`/student/learning/${learningAnalytics.currentModule.syllabusId}`)
                }
              >
                <Play size={14} aria-hidden="true" />
                <span>Resume: {learningAnalytics.currentModule.moduleTitle}</span>
              </button>
            )}
          </div>

          <div className="quiz-review-summary-grid" style={{ marginBottom: 16 }}>
            <div className="quiz-review-stat">
              <small>Total Learning Time</small>
              <strong>{learningAnalytics?.totalLearningFormatted || "00:00:00"}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Total PDF Reading Time</small>
              <strong>{learningAnalytics?.totalPdfReadingFormatted || "00:00:00"}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Modules Started</small>
              <strong>{learningAnalytics?.totalModulesStarted ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Modules Completed</small>
              <strong style={{ color: "#10b981" }}>
                {learningAnalytics?.totalModulesCompleted ?? 0}
              </strong>
            </div>
            <div className="quiz-review-stat">
              <small>Total PDFs Opened</small>
              <strong>{learningAnalytics?.totalPdfsOpened ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Current Module</small>
              <strong style={{ fontSize: 13 }}>
                {learningAnalytics?.currentModule?.moduleTitle || "None active"}
              </strong>
            </div>
            <div className="quiz-review-stat">
              <small>Last Reading Activity</small>
              <strong style={{ fontSize: 12.5 }}>
                {learningAnalytics?.lastReadingAt
                  ? new Date(learningAnalytics.lastReadingAt).toLocaleString()
                  : "Not recorded yet"}
              </strong>
            </div>
          </div>

          <h3 style={{ margin: "8px 0 10px" }}>Reading Progress per Subject</h3>
          {(learningAnalytics?.subjectProgress || []).length === 0 ? (
            <p className="empty-state">
              No subject reading analytics yet. Open any assigned syllabus to begin reading.
            </p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: 165 }}>Subject</th>
                    <th style={{ minWidth: 185 }}>Syllabus</th>
                    <th style={{ minWidth: 110 }}>Modules</th>
                    <th style={{ minWidth: 125 }}>Active Reading</th>
                    <th style={{ minWidth: 155 }}>Last Read</th>
                    <th style={{ minWidth: 135 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {learningAnalytics.subjectProgress.map((sp) => (
                    <tr key={sp.syllabusId}>
                      <td>
                        <strong>{sp.subjectName}</strong>{" "}
                        {sp.subjectCode ? `(${sp.subjectCode})` : ""}
                      </td>
                      <td>{sp.syllabusTitle}</td>
                      <td>
                        {sp.completedModules} / {sp.totalModules} ({sp.progressPercentage}%)
                      </td>
                      <td>
                        <strong>{sp.activeReadingFormatted || formatHMS(sp.activeReadingSeconds)}</strong>{" "}
                        <small style={{ color: "var(--color-muted)" }}>
                          ({formatReadableDuration(sp.activeReadingSeconds)})
                        </small>
                      </td>
                      <td>
                        {sp.lastReadingAt
                          ? new Date(sp.lastReadingAt).toLocaleString()
                          : "—"}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="view-button"
                          style={{ minHeight: 32, padding: "5px 10px", fontSize: 12 }}
                          onClick={() => navigate(`/student/learning/${sp.syllabusId}`)}
                        >
                          <Play size={13} aria-hidden="true" />
                          <span>{sp.startedModules > 0 ? "Continue" : "Start"}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </MotionCard>

        <AIStudyPromoCard role="student" />

        {/* THREE EDUCATIONAL LAB VISUAL CARDS */}
        <DashboardVisualShowcase />

        {/* MY ATTENDANCE SUMMARY & RECORDS */}
        <MotionCard id="my-attendance" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <CalendarDays size={20} className="section-title-icon" aria-hidden="true" />
                <span>My Attendance Overview</span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Verified subject and lab attendance recorded by your faculty.
              </small>
            </div>
            <span className="submission-section-badge">
              {attendanceSummary ? `${attendanceSummary.attendancePercentage}% Overall` : "0% Overall"}
            </span>
          </div>

          <div className="quiz-review-summary-grid">
            <div className="quiz-review-stat">
              <small>Total Sessions</small>
              <strong>{attendanceSummary?.totalRecords ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Present</small>
              <strong style={{ color: "#10b981" }}>{attendanceSummary?.presentCount ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Absent</small>
              <strong style={{ color: "#ef4444" }}>{attendanceSummary?.absentCount ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Late</small>
              <strong style={{ color: "#f59e0b" }}>{attendanceSummary?.lateCount ?? 0}</strong>
            </div>
            <div className="quiz-review-stat">
              <small>Attendance %</small>
              <strong>{attendanceSummary?.attendancePercentage ?? 0}%</strong>
            </div>
          </div>

          {attendanceRecords.length === 0 ? (
            <p className="empty-state">No attendance records marked for you yet.</p>
          ) : (
            <div className="table-scroll" style={{ marginTop: 12 }}>
              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: 105 }}>Date</th>
                    <th style={{ minWidth: 165 }}>Subject</th>
                    <th style={{ minWidth: 150 }}>Session / Practical</th>
                    <th style={{ minWidth: 100 }}>Status</th>
                    <th style={{ minWidth: 130 }}>Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {attendanceRecords.slice(0, 12).map((rec) => (
                    <tr key={rec._id}>
                      <td>{rec.date}</td>
                      <td>
                        {rec.subjectId?.name || "Subject"}{" "}
                        {rec.subjectId?.subjectCode ? `(${rec.subjectId.subjectCode})` : ""}
                      </td>
                      <td>{rec.practicalId?.title || "Regular Class"}</td>
                      <td>
                        <span
                          className={`status-badge ${
                            rec.status === "present"
                              ? "reviewed"
                              : rec.status === "absent"
                                ? "danger-badge"
                                : "pending"
                          }`}
                        >
                          {rec.status}
                        </span>
                      </td>
                      <td>{rec.remarks || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </MotionCard>

        {/* STUDENT SUBJECT 3D FLIP CARDS (MARKS & ATTENDANCE) */}
        {studentSubjectCards.length > 0 && (
          <MotionCard id="student-subject-cards" className="dashboard-card">
            <div className="section-title-row">
              <div>
                <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Award size={20} className="section-title-icon" aria-hidden="true" />
                  <span>My Academic Cards — Marks &amp; Attendance ({studentSubjectCards.length})</span>
                </h2>
                <small style={{ color: "var(--color-muted)" }}>
                  Click or tap any card to flip 3D and inspect your marks &amp; attendance for that subject.
                </small>
              </div>
            </div>

            <div className="slwm-flip-grid">
              {paginatedSubjectCards.map((entry) => (
                <StudentFlipCard
                  key={`stu-flip-${entry.subId}`}
                  title={entry.subject.name}
                  subtitle={entry.subject.subjectCode || "SUBJECT"}
                  metaLine={[
                    `Sem ${entry.subject.semester || 1}`,
                    entry.subject.facultyId?.name || "Faculty",
                  ].join(" · ")}
                  avatarSrc={user?.profilePhoto}
                  avatarName={user?.name || entry.subject.name}
                  practicalText={entry.practicalText}
                  mcqText={entry.mcqText}
                  attendancePctText={entry.attendancePctText}
                  attendanceDetail={entry.attendanceDetail}
                  onViewDetails={() => setSelectedSubjectDetail(entry.subject)}
                  detailButtonLabel="Subject Details"
                />
              ))}
            </div>

            <PaginationControls
              page={safeSubjectCardPage}
              totalPages={totalSubjectCardPages}
              totalItems={studentSubjectCards.length}
              pageSize={SUBJECT_CARD_SIZE}
              onPageChange={setSubjectCardPage}
              itemLabel="subjects"
            />
          </MotionCard>
        )}

        {/* ENROLLED SUBJECTS & RECENT NOTIFICATIONS */}
        <MotionCard className="highlights-grid" aria-label="Enrolled Subjects and Recent Notifications">
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BookOpen size={18} aria-hidden="true" />
              <span>Enrolled Subjects ({subjects.length})</span>
            </h3>
            {subjects.length === 0 ? (
              <p className="empty-state">No department subjects assigned yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {subjects.slice(0, 6).map((sub) => (
                  <div
                    key={sub._id}
                    className="activity-timeline-item clickable-row"
                    style={{ cursor: "pointer" }}
                    onClick={() => setSelectedSubjectDetail(sub)}
                  >
                    <span className="activity-dot is-indigo" />
                    <div className="activity-body" style={{ width: "100%" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                        <strong>
                          {sub.name} ({sub.subjectCode})
                        </strong>
                        <Eye size={14} aria-hidden="true" />
                      </div>
                      <small>
                        Semester {sub.semester || "1"} ·{" "}
                        {sub.department || "General"}
                        {sub.facultyId?.name ? ` · ${sub.facultyId.name}` : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Bell size={18} aria-hidden="true" />
              <span>Recent Notifications</span>
            </h3>
            {notifications.length === 0 ? (
              <p className="empty-state">No recent notifications. You are all caught up.</p>
            ) : (
              <div className="activity-timeline-list">
                {notifications.map((note) => (
                  <div key={note._id} className="activity-timeline-item">
                    <span
                      className={`activity-dot ${
                        note.isRead ? "is-teal" : "is-amber"
                      }`.trim()}
                    />
                    <div className="activity-body">
                      <strong>{note.title || "Academic Alert"}</strong>
                      <small>
                        {note.message}
                        {note.createdAt
                          ? ` · ${new Date(note.createdAt).toLocaleDateString()}`
                          : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionCard>

        {/* PENDING WORK & EARNED CERTIFICATES */}
        <MotionCard
          id="earned-certificates"
          className="highlights-grid"
          style={{ marginTop: 20 }}
          aria-label="Pending Practicals and Certificates"
        >
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Clock3 size={18} aria-hidden="true" />
              <span>Pending Work ({pendingWorkCount})</span>
            </h3>
            {pendingWorkPracticals.length === 0 ? (
              <p className="empty-state">
                Great job! All assigned practicals have been submitted.
              </p>
            ) : (
              <div className="activity-timeline-list">
                {pendingWorkPracticals.slice(0, 5).map((item) => (
                  <div key={item._id} className="activity-timeline-item">
                    <span className="activity-dot is-amber" />
                    <div className="activity-body" style={{ width: "100%" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong>{item.title}</strong>
                        <a
                          href="#submit-practical"
                          className="view-button"
                          style={{ padding: "5px 10px", minHeight: 30, fontSize: 12 }}
                          onClick={() => setSelectedPractical(item._id)}
                        >
                          Submit
                        </a>
                      </div>
                      <small>
                        {item.subjectId?.name || "Subject"} · Due:{" "}
                        {item.dueDate
                          ? new Date(item.dueDate).toLocaleDateString()
                          : "Open"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Award size={18} aria-hidden="true" />
              <span>Certificates &amp; Recent Submissions</span>
            </h3>
            {submissions.length === 0 && completedQuizAttempts.length === 0 ? (
              <p className="empty-state">
                Submit a practical or complete an MCQ test to unlock certificates and activity history.
              </p>
            ) : (
              <div className="activity-timeline-list">
                {completedQuizAttempts.slice(0, 3).map((attempt) => (
                  <div key={attempt._id} className="activity-timeline-item">
                    <span className="activity-dot is-teal" />
                    <div className="activity-body" style={{ width: "100%" }}>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <strong>{attempt.quizId?.title || "MCQ Certificate"}</strong>
                        <button
                          type="button"
                          className="view-button"
                          style={{ padding: "5px 10px", minHeight: 30, fontSize: 12 }}
                          onClick={() => downloadCertificateFromDashboard(attempt)}
                        >
                          <Award size={13} aria-hidden="true" />
                          <span>Certificate</span>
                        </button>
                      </div>
                      <small>
                        Score: {attempt.score ?? 0}/{attempt.totalMarks ?? 0} (
                        {getAttemptPercentage(attempt).toFixed(0)}%)
                      </small>
                    </div>
                  </div>
                ))}
                {submissions.slice(0, 2).map((sub) => (
                  <div key={sub._id} className="activity-timeline-item">
                    <span
                      className={`activity-dot ${
                        String(sub.status).toLowerCase() === "reviewed"
                          ? "is-teal"
                          : "is-amber"
                      }`}
                    />
                    <div className="activity-body">
                      <strong>{sub.practicalId?.title || "Practical Submission"}</strong>
                      <small>
                        Status: {sub.status || "submitted"}
                        {sub.marks !== undefined && sub.marks !== null
                          ? ` · Marks: ${sub.marks}`
                          : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionCard>

        {/* MY MCQ ANALYTICS */}
        <MotionCard className="dashboard-card" style={{ marginTop: 20 }}>
          <div className="section-title-row">
            <h2>
              <BarChart3 size={21} />
              My MCQ Performance Analytics
            </h2>
            <div className="practical-actions">
              <button
                type="button"
                className="view-button"
                onClick={() => navigate("/student/quizzes")}
              >
                <span>View MCQ Tests</span>
              </button>
              <button
                type="button"
                className="view-button"
                onClick={downloadMyAnalyticsPdf}
                disabled={!completedQuizAttempts.length}
              >
                <Download size={16} />
                <span>Download Analytics PDF</span>
              </button>
            </div>
          </div>

          {quizHistoryError && (
            <div className="dashboard-error">{quizHistoryError}</div>
          )}

          {!quizHistoryError && completedQuizAttempts.length === 0 && (
            <div className="empty-state">
              <Trophy size={28} />
              <p>No completed MCQ tests yet. Your performance analytics will appear after you submit a test.</p>
            </div>
          )}

          {completedQuizAttempts.length > 0 && (
            <>
              <div className="dashboard-stats">
                <div className="dashboard-card">
                  <h3><AnimatedCounter value={completedQuizAttempts.length} /></h3>
                  <p>Completed MCQ Tests</p>
                </div>
                <div className="dashboard-card">
                  <h3><AnimatedCounter value={averagePercentage} decimals={1} suffix="%" /></h3>
                  <p>Average Score</p>
                </div>
                <div className="dashboard-card">
                  <h3><AnimatedCounter value={highestPercentage} decimals={1} suffix="%" /></h3>
                  <p>Highest Score</p>
                  {highestAttempt && (
                    <small>{highestAttempt.quizId?.title || "Top test"}</small>
                  )}
                </div>
                <div className="dashboard-card">
                  <h3><AnimatedCounter value={passPercentage} decimals={1} suffix="%" /></h3>
                  <p>Pass Percentage</p>
                  <small>Based on 50% score threshold</small>
                </div>
              </div>

              <div className="dashboard-grid">
                <div className="dashboard-card">
                  <h3>
                    <TrendingUp size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Subject-wise Performance
                  </h3>
                  {subjectAnalytics.map((item) => (
                    <div key={item.subject} style={{ margin: "14px 0" }}>
                      <div className="section-title-row">
                        <strong>{item.subject}</strong>
                        <small>
                          <AnimatedCounter value={item.average} decimals={1} suffix="%" duration={0.7} /> · {item.attempts} test(s)
                        </small>
                      </div>
                      <div
                        role="progressbar"
                        aria-label={`${item.subject} average score`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round(item.average)}
                        style={{ height: 10, background: "var(--color-border)", borderRadius: 20, overflow: "hidden" }}
                      >
                        <motion.div
                          initial={{ scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true, amount: "some" }}
                          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                          style={{
                            width: `${Math.max(0, Math.min(100, item.average))}%`,
                            height: "100%",
                            background: "linear-gradient(90deg, #4f46e5, #0ea5e9)",
                            borderRadius: 20,
                            transformOrigin: "left",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="dashboard-card">
                  <h3>
                    <Activity size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />
                    Monthly Test Progress
                  </h3>
                  <small>Completed tests in the last six calendar months</small>
                  {monthlyActivity.map((month) => (
                    <div key={month.key} style={{ margin: "13px 0" }}>
                      <div className="section-title-row">
                        <strong>{month.label}</strong>
                        <small>
                          <AnimatedCounter value={month.count} duration={0.65} /> test(s)
                        </small>
                      </div>
                      <div
                        style={{ height: 10, background: "var(--color-border)", borderRadius: 20, overflow: "hidden" }}
                      >
                        <motion.div
                          initial={{ scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true, amount: "some" }}
                          transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                          style={{
                            width: `${(month.count / maxMonthlyCount) * 100}%`,
                            height: "100%",
                            background: "linear-gradient(90deg, #14b8a6, #10b981)",
                            borderRadius: 20,
                            transformOrigin: "left",
                          }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="dashboard-card">
                <h3>
                  <Target size={18} style={{ verticalAlign: "middle", marginRight: 6 }} />
                  My Test History
                </h3>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th style={{ minWidth: "150px" }}>Quiz</th>
                        <th style={{ minWidth: "140px" }}>Subject</th>
                        <th style={{ minWidth: "90px" }}>Score</th>
                        <th style={{ minWidth: "95px" }}>Percentage</th>
                        <th style={{ minWidth: "120px" }}>Status</th>
                        <th style={{ minWidth: "150px" }}>Submitted At</th>
                        <th style={{ minWidth: "120px" }}>Review</th>
                      </tr>
                    </thead>
                    <tbody>
                      {completedQuizAttempts.map((attempt) => (
                        <tr
                          key={attempt._id}
                          className="clickable-row"
                          onClick={() => setReviewAttemptDetail(attempt)}
                        >
                          <td><strong>{attempt.quizId?.title || "MCQ Test"}</strong></td>
                          <td>{attempt.quizId?.subjectId?.name || "N/A"}</td>
                          <td>{attempt.score ?? 0} / {attempt.totalMarks ?? 0}</td>
                          <td>{getAttemptPercentage(attempt).toFixed(2)}%</td>
                          <td>
                            <span className="status-badge reviewed">
                              {attempt.status === "auto_submitted" ? "Auto Submitted" : "Submitted"}
                            </span>
                          </td>
                          <td>
                            {attempt.submittedAt
                              ? new Date(attempt.submittedAt).toLocaleString("en-IN")
                              : "N/A"}
                          </td>
                          <td>
                            <button
                              type="button"
                              className="view-button"
                              style={{ minHeight: 32, padding: "5px 10px", fontSize: 12 }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setReviewAttemptDetail(attempt);
                              }}
                            >
                              <Eye size={13} aria-hidden="true" />
                              <span>Answers</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </MotionCard>

        {/* ERROR AND SUCCESS MESSAGES */}
        {error && (
          <p className="dashboard-error">{error}</p>
        )}

        {message && (
          <p className="dashboard-success">{message}</p>
        )}

        {/* AVAILABLE PRACTICALS */}
        <MotionCard id="available-practicals" className="dashboard-card">

          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ClipboardList size={20} className="section-title-icon" aria-hidden="true" />
            <span>Available Practicals ({practicals.length})</span>
          </h2>

          {practicals.map((item) => (
            <div
              className="practical-item clickable-row"
              key={item._id}
              onClick={() => setSelectedPracticalDetail(item)}
            >
              <div>
                <h3>{item.title}</h3>

                <p>{item.description}</p>

                <small>
                  Subject: {item.subjectId?.name || "N/A"} |
                  Faculty: {item.facultyId?.name || "Not assigned"} |
                  Due: {new Date(item.dueDate).toLocaleString()}
                </small>
              </div>

              <div className="practical-actions">
                <button
                  type="button"
                  className="view-button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedPracticalDetail(item);
                  }}
                >
                  <Eye size={14} aria-hidden="true" />
                  <span>Details</span>
                </button>
              </div>
            </div>
          ))}

          {!practicals.length && (
            <p className="empty-state">
              No practicals assigned yet. Please contact your Faculty.
            </p>
          )}

        </MotionCard>

        {/* SUBMIT PRACTICAL */}
        <MotionCard id="submit-practical" className="dashboard-card">

          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Send size={20} className="section-title-icon" aria-hidden="true" />
            <span>Submit Practical</span>
          </h2>

          <form
            onSubmit={submitPractical}
            className="dashboard-form"
          >

            {/* SELECT PRACTICAL */}
            <label>Select Practical</label>

            <select
              value={selectedPractical}
              onChange={(e) =>
                setSelectedPractical(e.target.value)
              }
              required
            >
              <option value="">Select Practical</option>

              {practicals.map((item) => (
                <option
                  key={item._id}
                  value={item._id}
                >
                  {item.title}
                </option>
              ))}

            </select>

            {/* PDF UPLOAD */}
            <label htmlFor="practical-pdf-input">
              <FileText size={16} aria-hidden="true" />
              <span>Practical PDF (Maximum 10 MB)</span>
            </label>

            <label
              htmlFor="practical-pdf-input"
              className="slwm-file-picker-label slwm-upload-drop-tile"
            >
              <FileText size={16} aria-hidden="true" />
              <span className="slwm-file-picker-text">
                {pdfFile
                  ? `${pdfFile.name} (${(pdfFile.size / (1024 * 1024)).toFixed(2)} MB)`
                  : "Choose Practical PDF file (Max 10 MB)"}
              </span>
              {pdfFile && (
                <button
                  type="button"
                  className="cancel-button slwm-upload-clear-chip"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setPdfFile(null);
                  }}
                >
                  Clear
                </button>
              )}
            </label>
            <input
              id="practical-pdf-input"
              type="file"
              className="slwm-sr-only-file-input"
              accept=".pdf,application/pdf"
              onChange={handlePdfChange}
            />

            {/* IMAGE UPLOAD */}
            <label htmlFor="practical-images-input">
              <ImagePlus size={16} aria-hidden="true" />
              <span>Practical Output Photos (1–5 images)</span>
            </label>

            <label
              htmlFor="practical-images-input"
              className="slwm-file-picker-label slwm-upload-drop-tile"
            >
              <ImagePlus size={16} aria-hidden="true" />
              <span className="slwm-file-picker-text">
                {imageFiles.length > 0
                  ? `${imageFiles.length} / 5 output photo(s) selected — click to replace`
                  : "Choose 1–5 Output Photos (JPG, JPEG, PNG · Max 5 MB each)"}
              </span>
            </label>
            <input
              id="practical-images-input"
              type="file"
              className="slwm-sr-only-file-input"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              multiple
              onChange={handleImageChange}
            />

            <small style={{ color: "var(--color-muted)" }}>
              Allowed formats: JPG, JPEG, PNG. Maximum 5 images and 5 MB per image.
            </small>

            {/* SELECTED IMAGES THUMBNAIL PREVIEW */}
            {imagePreviews.length > 0 && (
              <div className="slwm-practical-preview-wrap">
                <div className="slwm-student-picker-head">
                  <strong>Selected Photos ({imagePreviews.length}/5)</strong>
                  <button
                    type="button"
                    className="cancel-button"
                    style={{ minHeight: 28, padding: "2px 10px", fontSize: 12 }}
                    onClick={() => setImageFiles([])}
                  >
                    Clear All
                  </button>
                </div>

                <div className="slwm-practical-preview-grid">
                  {imagePreviews.map((item, index) => (
                    <div key={`${item.name}-${index}`} className="slwm-practical-thumb-card">
                      <img
                        src={item.url}
                        alt={`Selected practical preview ${index + 1}`}
                        className="slwm-practical-thumb-img"
                      />
                      <div className="slwm-practical-thumb-meta">
                        <small title={item.name}>{item.name}</small>
                        <span>{item.sizeLabel}</span>
                      </div>
                      <button
                        type="button"
                        className="slwm-thumb-remove-btn"
                        aria-label={`Remove ${item.name}`}
                        title="Remove photo"
                        onClick={() => removeSelectedImageAt(index)}
                      >
                        <X size={13} aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={loading || !practicals.length}
            >
              {loading ? (
                <>
                  <LoaderCircle size={16} className="working-icon-animation" aria-hidden="true" />
                  <span>Uploading...</span>
                </>
              ) : (
                <>
                  <Send size={16} aria-hidden="true" />
                  <span>Submit Practical</span>
                </>
              )}
            </button>

          </form>

        </MotionCard>

        {/* MY SUBMISSION STATUS */}
        <MotionCard id="submission-status" className="dashboard-card">

          <div className="section-title-row">

            <h2>
              <Activity
                className="section-title-icon animated-working-icon"
                aria-hidden="true"
              />

              My Submission Status
            </h2>

            <span className="status-live-label">
              <span className="status-live-dot" />
              Status overview
            </span>

          </div>

          {paginatedSubmissions.map((item) => {

            const status = String(
              item.status || "pending"
            ).toLowerCase();

            const statusIcon =
              status === "reviewed" ? (
                <CheckCircle2
                  className="submission-status-icon success-icon-animation"
                  aria-hidden="true"
                />
              ) : status === "submitted" ? (
                <LoaderCircle
                  className="submission-status-icon working-icon-animation"
                  aria-hidden="true"
                />
              ) : (
                <Clock3
                  className="submission-status-icon pending-icon-animation"
                  aria-hidden="true"
                />
              );

            return (
              <div
                className="practical-item clickable-row"
                key={item._id}
                onClick={() => setSelectedSubmissionDetail(item)}
              >

                <div>

                  <h3>
                    {item.practicalId?.title || "Practical"}
                  </h3>

                  <p className="student-submission-status-line">
                    Status:

                    <span className={`status-badge ${status}`}>
                      {statusIcon}
                      {item.status || "pending"}
                    </span>
                  </p>

                  <p>
                    Marks: {item.marks ?? "Not reviewed"}
                  </p>

                  <p>
                    Feedback: {item.feedback || "No feedback yet"}
                  </p>

                  <small>
                    Submitted:{" "}
                    {item.submittedAt
                      ? new Date(item.submittedAt).toLocaleString()
                      : "Not available"}
                  </small>

                  <small>
                    Uploaded Images: {item.imageFiles?.length || 0}
                  </small>

                </div>

                <div className="practical-actions">
                  <button
                    type="button"
                    className="view-button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedSubmissionDetail(item);
                    }}
                  >
                    <Eye size={14} aria-hidden="true" />
                    <span>Details</span>
                  </button>
                </div>

              </div>
            );
          })}

          {!submissions.length && (
            <div className="empty-state student-empty-submissions">

              <Clock3
                className="empty-state-icon pending-icon-animation"
                aria-hidden="true"
              />

              <p>No submissions yet.</p>

            </div>
          )}

          <PaginationControls
            page={safeSubmissionPage}
            totalPages={totalSubmissionPages}
            totalItems={submissions.length}
            pageSize={SUBMISSION_PAGE_SIZE}
            onPageChange={setSubmissionPage}
            itemLabel="submissions"
          />

        </MotionCard>

      </main>

      {/* STUDENT SUBJECT DETAIL MODAL */}
      <MotionModal
        open={Boolean(selectedSubjectDetail)}
        onClose={() => setSelectedSubjectDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Subject Details"
      >
        {selectedSubjectDetail && (() => {
          const subjectPracticals = practicals.filter(
            (p) =>
              String(p.subjectId?._id || p.subjectId) ===
              String(selectedSubjectDetail._id)
          );
          const subjectAttendance = attendanceRecords.filter(
            (r) =>
              String(r.subjectId?._id || r.subjectId) ===
              String(selectedSubjectDetail._id)
          );
          const presentCount = subjectAttendance.filter(
            (r) => r.status === "present" || r.status === "late"
          ).length;

          return (
            <div>
              <div className="admin-modal-header">
                <div>
                  <h2>
                    {selectedSubjectDetail.name} ({selectedSubjectDetail.subjectCode})
                  </h2>
                  <p>
                    Department: {selectedSubjectDetail.department || "General"} · Semester{" "}
                    {selectedSubjectDetail.semester || 1}
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedSubjectDetail(null)}
                  aria-label="Close subject details"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="detail-grid">
                <div className="detail-field-card">
                  <small>Subject Code</small>
                  <strong>{selectedSubjectDetail.subjectCode}</strong>
                </div>
                <div className="detail-field-card">
                  <small>Department</small>
                  <strong>{selectedSubjectDetail.department || "General"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>Assigned Faculty</small>
                  <strong>{selectedSubjectDetail.facultyId?.name || "Not assigned"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>My Attendance Here</small>
                  <strong>
                    {subjectAttendance.length
                      ? `${presentCount}/${subjectAttendance.length} sessions`
                      : "No records"}
                  </strong>
                </div>
              </div>

              <h3 style={{ marginTop: 16 }}>
                Assigned Practicals ({subjectPracticals.length})
              </h3>
              {subjectPracticals.length === 0 ? (
                <p className="empty-state">No practicals assigned in this subject yet.</p>
              ) : (
                <div className="activity-timeline-list">
                  {subjectPracticals.map((p) => (
                    <div key={p._id} className="activity-timeline-item">
                      <span className="activity-dot is-teal" />
                      <div className="activity-body">
                        <strong>{p.title}</strong>
                        <small>
                          Due:{" "}
                          {p.dueDate
                            ? new Date(p.dueDate).toLocaleDateString()
                            : "Open"}{" "}
                          · Max Marks: {p.maxMarks}
                        </small>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="admin-modal-actions" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setSelectedSubjectDetail(null)}
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </MotionModal>

      {/* STUDENT PRACTICAL DETAIL MODAL */}
      <MotionModal
        open={Boolean(selectedPracticalDetail)}
        onClose={() => setSelectedPracticalDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Practical Assignment Details"
      >
        {selectedPracticalDetail && (
          <div>
            <div className="admin-modal-header">
              <div>
                <h2>{selectedPracticalDetail.title}</h2>
                <p>
                  {selectedPracticalDetail.subjectId?.name || "Subject"} · Faculty:{" "}
                  {selectedPracticalDetail.facultyId?.name || "Assigned Faculty"}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedPracticalDetail(null)}
                aria-label="Close practical details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="detail-grid">
              <div className="detail-field-card">
                <small>Subject</small>
                <strong>{selectedPracticalDetail.subjectId?.name || "N/A"}</strong>
              </div>
              <div className="detail-field-card">
                <small>Maximum Marks</small>
                <strong>{selectedPracticalDetail.maxMarks || 10}</strong>
              </div>
              <div className="detail-field-card">
                <small>Due Date</small>
                <strong>
                  {selectedPracticalDetail.dueDate
                    ? new Date(selectedPracticalDetail.dueDate).toLocaleString()
                    : "Open"}
                </strong>
              </div>
              <div className="detail-field-card">
                <small>Status</small>
                <strong>
                  {submittedPracticalIds.has(String(selectedPracticalDetail._id))
                    ? "Submitted"
                    : "Pending Submission"}
                </strong>
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                padding: 14,
                borderRadius: 12,
                border: "1px solid var(--color-border)",
                background: "var(--color-surface-alt)",
              }}
            >
              <small style={{ color: "var(--color-muted)", display: "block", marginBottom: 4 }}>
                Description &amp; Instructions
              </small>
              <p style={{ margin: 0 }}>{selectedPracticalDetail.description}</p>
            </div>

            <div className="admin-modal-actions" style={{ marginTop: 18 }}>
              <button
                type="button"
                className="cancel-button"
                onClick={() => setSelectedPracticalDetail(null)}
              >
                Close
              </button>
              <a
                href="#submit-practical"
                className="edit-button"
                style={{ textDecoration: "none" }}
                onClick={() => {
                  setSelectedPractical(selectedPracticalDetail._id);
                  setSelectedPracticalDetail(null);
                }}
              >
                <Send size={14} aria-hidden="true" />
                <span>Submit Practical</span>
              </a>
            </div>
          </div>
        )}
      </MotionModal>

      {/* STUDENT SUBMISSION DETAIL MODAL */}
      <MotionModal
        open={Boolean(selectedSubmissionDetail)}
        onClose={() => setSelectedSubmissionDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Submission Details"
      >
        {selectedSubmissionDetail && (
          <div>
            <div className="admin-modal-header">
              <div>
                <h2>{selectedSubmissionDetail.practicalId?.title || "Practical Submission"}</h2>
                <p>
                  Submitted:{" "}
                  {selectedSubmissionDetail.submittedAt
                    ? new Date(selectedSubmissionDetail.submittedAt).toLocaleString()
                    : "N/A"}
                </p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedSubmissionDetail(null)}
                aria-label="Close submission details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="detail-grid">
              <div className="detail-field-card">
                <small>Status</small>
                <strong style={{ textTransform: "capitalize" }}>
                  {selectedSubmissionDetail.status || "submitted"}
                </strong>
              </div>
              <div className="detail-field-card">
                <small>Marks Awarded</small>
                <strong>
                  {selectedSubmissionDetail.marks ?? "Pending faculty review"}
                </strong>
              </div>
              <div className="detail-field-card">
                <small>PDF Document</small>
                <strong>
                  {selectedSubmissionDetail.pdfFile?.originalName || "Uploaded PDF"}
                </strong>
              </div>
              <div className="detail-field-card">
                <small>Attached Images</small>
                <strong>{selectedSubmissionDetail.imageFiles?.length || 0} image(s)</strong>
              </div>
            </div>

            <div
              style={{
                marginTop: 14,
                padding: 14,
                borderRadius: 12,
                border: "1px solid var(--color-border)",
                background: "var(--color-surface-alt)",
              }}
            >
              <small style={{ color: "var(--color-muted)", display: "block", marginBottom: 4 }}>
                Faculty Feedback
              </small>
              <p style={{ margin: 0 }}>
                {selectedSubmissionDetail.feedback || "No faculty feedback yet."}
              </p>
            </div>

            <div className="admin-modal-actions" style={{ marginTop: 18 }}>
              <button
                type="button"
                className="cancel-button"
                onClick={() => setSelectedSubmissionDetail(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </MotionModal>

      {/* STUDENT PERSONAL PROFILE DETAIL MODAL */}
      <MotionModal
        open={profileDetailOpen}
        onClose={() => setProfileDetailOpen(false)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="My Profile and Department Information"
      >
        <div className="admin-modal-header">
          <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
            <UserAvatar
              src={user?.profilePhoto}
              name={user?.name || "Student"}
              size={52}
            />
            <div>
              <h2>{user?.name || "Student Profile"}</h2>
              <p>Your personal academic profile &amp; department overview.</p>
            </div>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => setProfileDetailOpen(false)}
            aria-label="Close profile details"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="detail-grid">
          <div className="detail-field-card">
            <small>
              <Mail size={13} aria-hidden="true" /> Email
            </small>
            <strong>{user?.email || "N/A"}</strong>
          </div>
          <div className="detail-field-card">
            <small>
              <GraduationCap size={13} aria-hidden="true" /> Enrollment Number
            </small>
            <strong>{user?.enrollmentNumber || "N/A"}</strong>
          </div>
          <div className="detail-field-card">
            <small>
              <Building2 size={13} aria-hidden="true" /> Department
            </small>
            <strong>{user?.department || "General"}</strong>
          </div>
          <div className="detail-field-card">
            <small>
              <CalendarDays size={13} aria-hidden="true" /> Attendance
            </small>
            <strong>{attendanceSummary?.attendancePercentage ?? 0}%</strong>
          </div>
        </div>

        <div className="quiz-review-summary-grid" style={{ marginTop: 14 }}>
          <div className="quiz-review-stat">
            <small>Enrolled Subjects</small>
            <strong>{subjects.length}</strong>
          </div>
          <div className="quiz-review-stat">
            <small>Practicals</small>
            <strong>{practicals.length}</strong>
          </div>
          <div className="quiz-review-stat">
            <small>Submissions</small>
            <strong>{submissions.length}</strong>
          </div>
          <div className="quiz-review-stat">
            <small>MCQs Done</small>
            <strong>{completedQuizAttempts.length}</strong>
          </div>
        </div>

        <div className="admin-modal-actions" style={{ marginTop: 18 }}>
          <button
            type="button"
            className="cancel-button"
            onClick={() => setProfileDetailOpen(false)}
          >
            Close
          </button>
          <button
            type="button"
            className="edit-button"
            onClick={() => {
              setProfileDetailOpen(false);
              navigate("/profile");
            }}
          >
            Edit Profile &amp; Settings
          </button>
        </div>
      </MotionModal>

      {/* STUDENT QUIZ ANSWER REVIEW MODAL */}
      <MotionModal
        open={Boolean(reviewAttemptDetail)}
        onClose={() => setReviewAttemptDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="MCQ Answer Key Review"
      >
        <div className="admin-modal-header">
          <div>
            <h2>{reviewAttemptDetail?.quizId?.title || "MCQ Answer Review"}</h2>
            <p>
              Server-verified correct and incorrect answers after submission.
            </p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => setReviewAttemptDetail(null)}
            aria-label="Close quiz review"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <QuizReviewBreakdown attempt={reviewAttemptDetail} />

        <div className="admin-modal-actions" style={{ marginTop: 16 }}>
          <button
            type="button"
            className="cancel-button"
            onClick={() => setReviewAttemptDetail(null)}
          >
            Close
          </button>
        </div>
      </MotionModal>

    </div>
  );
};

export default StudentDashboard;
