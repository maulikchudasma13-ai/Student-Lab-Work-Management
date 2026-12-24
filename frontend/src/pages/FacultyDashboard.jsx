import { useEffect, useMemo, useState } from "react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";
import CreateStudentCard from "../components/CreateStudentCard";
import AnimatedCounter from "../components/AnimatedCounter";
import HeroBanner from "../components/HeroBanner";
import AIStudyPromoCard from "../components/AIStudyPromoCard";
import DashboardVisualShowcase from "../components/DashboardVisualShowcase";
import QuickAttendancePanel from "../components/QuickAttendancePanel";
import SyllabusManagerPanel from "../components/SyllabusManagerPanel";
import FacultyFeedbackResultsPanel from "../components/FacultyFeedbackResultsPanel";
import ProfilePhotoCard from "../components/ProfilePhotoCard";
import UserAvatar from "../components/UserAvatar";
import PhotoPreviewModal from "../components/PhotoPreviewModal";
import PaginationControls from "../components/PaginationControls";
import StudentFlipCard from "../components/StudentFlipCard";
import { MotionCard, MotionModal, TiltStatCard } from "../components/MotionPrimitives";
import { buildStudentMetricsMap } from "../utils/studentMetrics";
import heroFacultyImg from "../assets/backgrounds/hero-faculty.webp";

const TABLE_PAGE_SIZE = 10;
const CARD_PAGE_SIZE = 6;
const SUBMISSION_PAGE_SIZE = 8;
import {
  BadgeCheck,
  BarChart3,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  Clock3,
  Download,
  Eye,
  FilePlus2,
  GraduationCap,
  LoaderCircle,
  Mail,
  MessageSquareText,
  Pencil,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  Trash2,
  TrendingUp,
  Trophy,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

import { useNavigate } from "react-router-dom";

const initialForm = {
  title: "",
  description: "",
  subjectId: "",
  dueDate: "",
  maxMarks: 10,
  assignedStudents: [],
};

const FacultyDashboard = () => {
  const { user, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  // Dashboard Data
  const [subjects, setSubjects] = useState([]);
  const [practicals, setPracticals] = useState([]);
  const [students, setStudents] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [allPracticalSubmissions, setAllPracticalSubmissions] = useState([]);
  const [totalSubmissionsCount, setTotalSubmissionsCount] = useState(0);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [studentPage, setStudentPage] = useState(1);
  const [photoCardPage, setPhotoCardPage] = useState(1);
  const [submissionPage, setSubmissionPage] = useState(1);

  // Filters & Permitted Detail Modals
  const [studentSearch, setStudentSearch] = useState("");
  const [studentDeptFilter, setStudentDeptFilter] = useState("");
  const [selectedStudentDetail, setSelectedStudentDetail] = useState(null);
  const [selectedSubjectDetail, setSelectedSubjectDetail] = useState(null);
  const [authorizedStudentPhotos, setAuthorizedStudentPhotos] = useState([]);
  const [authorizedPhotoSearch, setAuthorizedPhotoSearch] = useState("");
  const [photoPreviewUser, setPhotoPreviewUser] = useState(null);

  // Faculty-owned MCQ analytics
  const [quizzes, setQuizzes] = useState([]);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");

  // Messages
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Create Practical
  const [form, setForm] = useState({ ...initialForm });

  // Edit Practical
  const [editingPracticalId, setEditingPracticalId] = useState("");
  const [editPracticalForm, setEditPracticalForm] = useState({
    ...initialForm,
  });
  const [editSaving, setEditSaving] = useState(false);

  // Submission Review
  const [selectedPracticalId, setSelectedPracticalId] = useState("");
  const [reviewData, setReviewData] = useState({});

  // Loading States
  const [loading, setLoading] = useState(false);
  const [reviewLoadingId, setReviewLoadingId] = useState("");
  const [downloadLoading, setDownloadLoading] = useState("");

  // Image Preview States
  const [previewImageUrl, setPreviewImageUrl] = useState("");
  const [previewImageName, setPreviewImageName] = useState("");
  const [previewLoading, setPreviewLoading] = useState("");

  // Load Dashboard Data
  const loadData = async () => {
    try {
      setAnalyticsLoading(true);
      setAnalyticsError("");

      const [subjectRes, practicalRes, studentRes, quizRes, authorizedPhotoRes, attendanceRes] =
        await Promise.all([
          api.get("/subjects"),
          api.get("/practicals"),
          api.get("/users/students"),
          api.get("/quizzes"),
          api.get("/users/authorized-students/photos").catch(() => ({
            data: { students: [] },
          })),
          api.get("/attendance").catch(() => ({
            data: { records: [] },
          })),
        ]);

      const loadedPracticals = practicalRes.data.practicals || [];
      setSubjects(subjectRes.data.subjects || []);
      setPracticals(loadedPracticals);
      setStudents(studentRes.data.students || []);
      setAuthorizedStudentPhotos(authorizedPhotoRes.data?.students || []);
      setAttendanceRecords(attendanceRes.data?.records || []);

      // Load all student submissions across faculty practicals for counts & recent activity
      const submissionGroups = await Promise.all(
        loadedPracticals.map(async (practicalItem) => {
          try {
            const subRes = await api.get(`/submissions/practical/${practicalItem._id}`);
            return (subRes.data.submissions || []).map((sub) => ({
              ...sub,
              practicalTitle: practicalItem.title,
            }));
          } catch {
            return [];
          }
        })
      );
      const flattenedSubs = submissionGroups.flat();
      setAllPracticalSubmissions(flattenedSubs);
      setTotalSubmissionsCount(flattenedSubs.length);

      // /quizzes returns only the signed-in faculty member's quizzes.
      const ownQuizzes = quizRes.data.quizzes || [];
      setQuizzes(ownQuizzes);

      // Load each owned quiz's attempts through the existing faculty-authorized
      // results endpoint. A failed quiz request does not hide the other results.
      let failedQuizResultRequests = 0;
      const resultGroups = await Promise.all(
        ownQuizzes.map(async (quiz) => {
          try {
            const response = await api.get(`/quizzes/${quiz._id}/results`);
            return (response.data.attempts || []).map((attempt) => ({
              ...attempt,
              quizTitle: quiz.title || attempt.quizId?.title || "MCQ Test",
              subjectName:
                attempt.quizId?.subjectId?.name ||
                quiz.subjectId?.name ||
                "N/A",
            }));
          } catch {
            failedQuizResultRequests += 1;
            return [];
          }
        })
      );

      setQuizAttempts(resultGroups.flat());
      setAnalyticsError(
        failedQuizResultRequests > 0
          ? `Results for ${failedQuizResultRequests} quiz(es) could not be loaded. Other available analytics are shown.`
          : ""
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load dashboard data"
      );
    } finally {
      setAnalyticsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // Revoke preview URL when component unmounts
  useEffect(() => {
    return () => {
      if (previewImageUrl) {
        window.URL.revokeObjectURL(previewImageUrl);
      }
    };
  }, [previewImageUrl]);

  // Create Practical
  const createPractical = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setLoading(true);

      await api.post("/practicals", {
        ...form,
        maxMarks: Number(form.maxMarks),
      });

      setForm({ ...initialForm });

      await loadData();

      const okMsg = "Practical created successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Failed to create practical";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setLoading(false);
    }
  };

  // Convert Server Date to Datetime-local Format
  const toDateTimeLocal = (value) => {
    if (!value) return "";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "";

    const localDate = new Date(
      date.getTime() - date.getTimezoneOffset() * 60000
    );

    return localDate.toISOString().slice(0, 16);
  };

  // Open Practical Edit Modal
  const startEditPractical = (practical) => {
    setEditingPracticalId(practical._id);

    setEditPracticalForm({
      title: practical.title || "",
      description: practical.description || "",
      subjectId:
        practical.subjectId?._id ||
        practical.subjectId ||
        "",
      dueDate: toDateTimeLocal(practical.dueDate),
      maxMarks: practical.maxMarks ?? 10,
      assignedStudents: (practical.assignedStudents || []).map(
        (student) => String(student?._id || student)
      ),
    });

    setError("");
    setMessage("");
  };

  // Close Practical Edit Modal
  const cancelEditPractical = () => {
    setEditingPracticalId("");
    setEditPracticalForm({ ...initialForm });
  };

  // Update Practical
  const updatePractical = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (
      !Number.isFinite(Number(editPracticalForm.maxMarks)) ||
      Number(editPracticalForm.maxMarks) < 1
    ) {
      setError("Maximum marks must be at least 1");
      return;
    }

    try {
      setEditSaving(true);

      await api.put(`/practicals/${editingPracticalId}`, {
        ...editPracticalForm,
        maxMarks: Number(editPracticalForm.maxMarks),
      });

      const practicalId = editingPracticalId;

      cancelEditPractical();

      await loadData();

      if (selectedPracticalId === practicalId) {
        const response = await api.get(
          `/submissions/practical/${practicalId}`
        );

        setSubmissions(response.data.submissions || []);
      }

      const okMsg = "Practical updated successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Unable to update practical";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setEditSaving(false);
    }
  };

  // Delete Practical
  const deletePractical = async (id) => {
    const confirmDelete = window.confirm(
      "Are you sure you want to delete this practical?"
    );

    if (!confirmDelete) return;

    try {
      setError("");
      setMessage("");

      await api.delete(`/practicals/${id}`);

      if (selectedPracticalId === id) {
        setSelectedPracticalId("");
        setSubmissions([]);
      }

      await loadData();

      const okMsg = "Practical deleted successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Unable to delete practical";
      setError(errMsg);
      toast?.error(errMsg);
    }
  };

  // View Student Submissions
  const viewSubmissions = async (practicalId) => {
    try {
      setError("");
      setMessage("");
      setLoading(true);

      setSelectedPracticalId(practicalId);
      setSubmissions([]);

      const response = await api.get(
        `/submissions/practical/${practicalId}`
      );

      setSubmissions(response.data.submissions || []);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Unable to load submissions";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setLoading(false);
    }
  };

  // Give Marks and Feedback
  const submitReview = async (submissionId) => {
    const data = reviewData[submissionId];

    if (data?.marks === undefined || data.marks === "") {
      const msg = "Please enter marks";
      setError(msg);
      toast?.warning(msg);
      return;
    }

    const marks = Number(data.marks);

    const selectedPractical = practicals.find(
      (item) => item._id === selectedPracticalId
    );

    const maxMarks = selectedPractical?.maxMarks || 10;

    if (
      !Number.isFinite(marks) ||
      marks < 0 ||
      marks > maxMarks
    ) {
      const msg = `Marks must be between 0 and ${maxMarks}`;
      setError(msg);
      toast?.warning(msg);
      return;
    }

    try {
      setError("");
      setMessage("");
      setReviewLoadingId(submissionId);

      await api.patch(
        `/submissions/${submissionId}/review`,
        {
          marks,
          feedback: data.feedback || "",
        }
      );

      const response = await api.get(
        `/submissions/practical/${selectedPracticalId}`
      );

      setSubmissions(response.data.submissions || []);

      const okMsg = "Marks and feedback submitted successfully!";
      setMessage(`✅ ${okMsg}`);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Failed to submit marks and feedback";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setReviewLoadingId("");
    }
  };

  const extractBlobErrorMessage = async (err, fallbackMessage) => {
    let errorMessage = err?.response?.data?.message || err?.message || fallbackMessage;

    if (err?.response?.data instanceof Blob) {
      try {
        const text = await err.response.data.text();
        const errorData = JSON.parse(text);
        if (errorData?.message) {
          errorMessage = errorData.message;
        }
      } catch {
        // Keep extracted status/fallback message
      }
    }

    return errorMessage || fallbackMessage;
  };

  // Download PDF or Image
  const downloadFile = async (
    submissionId,
    fileType,
    fileName,
    imageIndex = null
  ) => {
    if (!submissionId) {
      const msg = "Submission reference is missing.";
      setError(msg);
      toast?.error(msg);
      return;
    }

    if (
      fileType === "image" &&
      (imageIndex === null || imageIndex === undefined || Number(imageIndex) < 0)
    ) {
      const msg = "Image index is invalid.";
      setError(msg);
      toast?.error(msg);
      return;
    }

    const loadingKey =
      fileType === "image"
        ? `${submissionId}-image-${imageIndex}`
        : `${submissionId}-${fileType}`;

    try {
      setError("");
      setMessage("");
      setDownloadLoading(loadingKey);

      const downloadUrl =
        fileType === "image"
          ? `/submissions/${submissionId}/download/image/${imageIndex}`
          : `/submissions/${submissionId}/download/${fileType}`;

      const response = await api.get(downloadUrl, {
        responseType: "blob",
      });

      if (response.data.type === "application/json") {
        const errorData = JSON.parse(
          await response.data.text()
        );

        throw new Error(
          errorData.message || "Download failed"
        );
      }

      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement("a");

      link.href = url;
      link.download =
        fileName || `submission.${fileType}`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      window.setTimeout(() => {
        window.URL.revokeObjectURL(url);
      }, 1000);

      setMessage("File downloaded successfully!");
    } catch (err) {
      const errorMessage = await extractBlobErrorMessage(err, "Download failed");
      setError(errorMessage);
      toast?.error(errorMessage);
    } finally {
      setDownloadLoading("");
    }
  };

  // Open Image Preview
  const openImagePreview = async (
    submissionId,
    imageIndex,
    imageName
  ) => {
    if (
      !submissionId ||
      imageIndex === null ||
      imageIndex === undefined ||
      Number(imageIndex) < 0
    ) {
      const msg = "Image preview reference is invalid.";
      setError(msg);
      toast?.error(msg);
      return;
    }

    try {
      setError("");
      setPreviewLoading(`${submissionId}-${imageIndex}`);

      const response = await api.get(
        `/submissions/${submissionId}/download/image/${imageIndex}`,
        {
          responseType: "blob",
        }
      );

      if (response.data.type === "application/json") {
        const errorData = JSON.parse(
          await response.data.text()
        );

        throw new Error(
          errorData.message || "Image preview failed"
        );
      }

      if (!response.data.type?.startsWith("image/")) {
        throw new Error("Invalid image response");
      }

      if (previewImageUrl) {
        window.URL.revokeObjectURL(previewImageUrl);
      }

      const imageUrl = window.URL.createObjectURL(
        response.data
      );

      setPreviewImageUrl(imageUrl);
      setPreviewImageName(
        imageName || "Practical Image"
      );
    } catch (err) {
      const errorMessage = await extractBlobErrorMessage(
        err,
        "Unable to preview image"
      );
      setError(errorMessage);
      toast?.error(errorMessage);
    } finally {
      setPreviewLoading("");
    }
  };

  // Close Image Preview
  const closeImagePreview = () => {
    if (previewImageUrl) {
      window.URL.revokeObjectURL(previewImageUrl);
    }

    setPreviewImageUrl("");
    setPreviewImageName("");
  };

  // ==========================================
  // FACULTY MCQ ANALYTICS (OWN QUIZZES ONLY)
  // Pass threshold follows the Student Results UI: 50%.
  // ==========================================
  const completedQuizAttempts = quizAttempts.filter(
    (attempt) =>
      (attempt.status === "submitted" || attempt.status === "auto_submitted") &&
      attempt.submittedAt
  );

  const getAttemptPercentage = (attempt) => {
    if (
      attempt.percentage !== null &&
      attempt.percentage !== undefined &&
      attempt.percentage !== "" &&
      Number.isFinite(Number(attempt.percentage))
    ) {
      return Number(attempt.percentage);
    }
    const total = Number(attempt.totalMarks || 0);
    return total > 0
      ? (Number(attempt.score || 0) / total) * 100
      : 0;
  };

  const averageScore = completedQuizAttempts.length
    ? completedQuizAttempts.reduce(
        (sum, attempt) => sum + getAttemptPercentage(attempt),
        0
      ) / completedQuizAttempts.length
    : 0;

  const passedAttempts = completedQuizAttempts.filter(
    (attempt) => getAttemptPercentage(attempt) >= 50
  );

  const passPercentage = completedQuizAttempts.length
    ? (passedAttempts.length / completedQuizAttempts.length) * 100
    : 0;

  const uniqueAttemptedStudents = new Set(
    quizAttempts
      .map((attempt) =>
        attempt.studentId?._id ||
        (typeof attempt.studentId === "string" ? attempt.studentId : null)
      )
      .filter(Boolean)
      .map(String)
  ).size;

  // Build subject performance from this faculty's quizzes and completed attempts.
  const subjectMap = new Map();
  quizzes.forEach((quiz) => {
    const subjectName = quiz.subjectId?.name || "Unassigned Subject";
    if (!subjectMap.has(subjectName)) {
      subjectMap.set(subjectName, { subject: subjectName, attempts: 0, scoreTotal: 0 });
    }
  });

  completedQuizAttempts.forEach((attempt) => {
    const subjectName =
      attempt.subjectName ||
      attempt.quizId?.subjectId?.name ||
      "Unassigned Subject";
    if (!subjectMap.has(subjectName)) {
      subjectMap.set(subjectName, { subject: subjectName, attempts: 0, scoreTotal: 0 });
    }
    const item = subjectMap.get(subjectName);
    item.attempts += 1;
    item.scoreTotal += getAttemptPercentage(attempt);
  });

  const subjectPerformance = Array.from(subjectMap.values())
    .map((item) => ({
      ...item,
      average: item.attempts ? item.scoreTotal / item.attempts : 0,
    }))
    .sort((a, b) => b.average - a.average);

  // Last six calendar months of completed attempts.
  const monthBuckets = Array.from({ length: 6 }, (_, index) => {
    const date = new Date();
    date.setDate(1);
    date.setMonth(date.getMonth() - (5 - index));
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    return {
      key,
      label: date.toLocaleString("en-IN", { month: "short" }),
      count: 0,
    };
  });

  const monthMap = new Map(monthBuckets.map((item) => [item.key, item]));
  completedQuizAttempts.forEach((attempt) => {
    if (!attempt.submittedAt) return;
    const date = new Date(attempt.submittedAt);
    if (Number.isNaN(date.getTime())) return;
    const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
    const bucket = monthMap.get(key);
    if (bucket) bucket.count += 1;
  });

  // Top students are ranked by their average completed-attempt percentage.
  const studentMap = new Map();
  completedQuizAttempts.forEach((attempt) => {
    const student = attempt.studentId;
    const studentKey =
      student?._id ||
      (typeof student === "string" ? student : null);
    if (!studentKey) return;
    const key = String(studentKey);
    if (!studentMap.has(key)) {
      studentMap.set(key, {
        name: student?.name || "Student",
        enrollment: student?.enrollmentNumber || "N/A",
        attempts: 0,
        scoreTotal: 0,
      });
    }
    const item = studentMap.get(key);
    item.attempts += 1;
    item.scoreTotal += getAttemptPercentage(attempt);
  });

  const topStudents = Array.from(studentMap.values())
    .map((item) => ({
      ...item,
      average: item.attempts ? item.scoreTotal / item.attempts : 0,
    }))
    .sort((a, b) => b.average - a.average)
    .slice(0, 5);

  const downloadFacultyAnalyticsPdf = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("Faculty MCQ Analytics Report", 14, 17);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Faculty: ${user?.name || "Faculty"}`, 14, 24);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, 30);

    autoTable(doc, {
      startY: 36,
      head: [["Metric", "Value"]],
      body: [
        ["MCQ Tests", String(quizzes.length)],
        ["Total Attempts", String(quizAttempts.length)],
        ["Completed Attempts", String(completedQuizAttempts.length)],
        ["Students Attempted", String(uniqueAttemptedStudents)],
        ["Average Score", `${averageScore.toFixed(1)}%`],
        ["Pass Rate (50% or above)", `${passPercentage.toFixed(1)}%`],
      ],
      theme: "grid",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 9 },
    });

    let nextY = (doc.lastAutoTable?.finalY || 80) + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Subject-wise Performance", 14, nextY);
    autoTable(doc, {
      startY: nextY + 4,
      head: [["Subject", "Completed Attempts", "Average Score"]],
      body: subjectPerformance.map((item) => [
        item.subject,
        String(item.attempts),
        `${item.average.toFixed(1)}%`,
      ]),
      theme: "striped",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 8 },
    });

    nextY = (doc.lastAutoTable?.finalY || nextY + 12) + 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    doc.text("Top Performing Students", 14, nextY);
    autoTable(doc, {
      startY: nextY + 4,
      head: [["Student", "Enrollment", "Attempts", "Average"]],
      body: topStudents.map((item) => [
        item.name,
        item.enrollment,
        String(item.attempts),
        `${item.average.toFixed(1)}%`,
      ]),
      theme: "striped",
      headStyles: { fillColor: [23, 43, 77] },
      styles: { fontSize: 8 },
    });

    doc.save("Faculty_MCQ_Analytics_Report.pdf");
  };

  // Selected Practical
  const selectedPractical = practicals.find(
    (item) => item._id === selectedPracticalId
  );

  const approvedSubmissionsCount = allPracticalSubmissions.filter(
    (sub) => String(sub.status || "").toLowerCase() === "reviewed"
  ).length;
  const pendingReviewsCount = Math.max(
    0,
    allPracticalSubmissions.length - approvedSubmissionsCount
  );

  const recentStudentActivities = [
    ...allPracticalSubmissions.map((sub) => ({
      id: `sub-${sub._id}`,
      title: `${sub.studentId?.name || "Student"} · ${sub.practicalTitle || "Practical"}`,
      detail: `Submission ${sub.status || "submitted"}`,
      dotClass:
        String(sub.status).toLowerCase() === "reviewed"
          ? "is-teal"
          : "is-amber",
      date: sub.submittedAt || sub.createdAt,
    })),
    ...quizAttempts.map((attempt) => ({
      id: `quiz-${attempt._id}`,
      title: `${attempt.studentId?.name || "Student"} · ${attempt.quizTitle || "MCQ Test"}`,
      detail: `MCQ Score: ${attempt.score ?? 0}/${attempt.totalMarks ?? 0} · ${attempt.subjectName || "N/A"}`,
      dotClass: "is-indigo",
      date: attempt.submittedAt || attempt.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, 6);

  const facultyDepartments = Array.from(
    new Set(
      [user?.department, ...subjects.map((sub) => sub.department)]
        .map((d) => String(d || "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const studentDepartments = Array.from(
    new Set(
      students
        .map((st) => String(st.department || "").trim())
        .filter(Boolean)
    )
  ).sort((a, b) => a.localeCompare(b));

  const filteredStudents = students.filter((student) => {
    const query = studentSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      String(student.name || "").toLowerCase().includes(query) ||
      String(student.email || "").toLowerCase().includes(query) ||
      String(student.enrollmentNumber || "").toLowerCase().includes(query) ||
      String(student.department || "").toLowerCase().includes(query);
    const matchesDept =
      !studentDeptFilter ||
      String(student.department || "").trim().toLowerCase() ===
        studentDeptFilter.toLowerCase();
    return matchesSearch && matchesDept;
  });

  const authorizedPhotoById = new Map(
    authorizedStudentPhotos.map((student) => [
      String(student._id),
      student.profilePhoto || "",
    ])
  );

  const filteredAuthorizedPhotoStudents = authorizedStudentPhotos.filter((student) => {
    const query = authorizedPhotoSearch.trim().toLowerCase();
    if (!query) return true;
    return (
      String(student.name || "").toLowerCase().includes(query) ||
      String(student.enrollmentNumber || "").toLowerCase().includes(query) ||
      String(student.department || "").toLowerCase().includes(query)
    );
  });

  useEffect(() => {
    setStudentPage(1);
  }, [studentSearch, studentDeptFilter, students.length]);

  useEffect(() => {
    setPhotoCardPage(1);
  }, [authorizedPhotoSearch, authorizedStudentPhotos.length]);

  useEffect(() => {
    setSubmissionPage(1);
  }, [selectedPracticalId, submissions.length]);

  const studentMetricsMap = useMemo(
    () =>
      buildStudentMetricsMap({
        submissions: allPracticalSubmissions,
        quizAttempts,
        attendanceRecords,
      }),
    [allPracticalSubmissions, quizAttempts, attendanceRecords]
  );

  const totalStudentPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / TABLE_PAGE_SIZE)
  );
  const safeStudentPage = Math.min(studentPage, totalStudentPages);
  const paginatedStudents = filteredStudents.slice(
    (safeStudentPage - 1) * TABLE_PAGE_SIZE,
    safeStudentPage * TABLE_PAGE_SIZE
  );

  const totalPhotoCardPages = Math.max(
    1,
    Math.ceil(filteredAuthorizedPhotoStudents.length / CARD_PAGE_SIZE)
  );
  const safePhotoCardPage = Math.min(photoCardPage, totalPhotoCardPages);
  const paginatedAuthorizedStudents = filteredAuthorizedPhotoStudents.slice(
    (safePhotoCardPage - 1) * CARD_PAGE_SIZE,
    safePhotoCardPage * CARD_PAGE_SIZE
  );

  const totalSubmissionPages = Math.max(
    1,
    Math.ceil(submissions.length / SUBMISSION_PAGE_SIZE)
  );
  const safeSubmissionPage = Math.min(submissionPage, totalSubmissionPages);
  const paginatedSubmissions = submissions.slice(
    (safeSubmissionPage - 1) * SUBMISSION_PAGE_SIZE,
    safeSubmissionPage * SUBMISSION_PAGE_SIZE
  );

  const openStudentDetail = async (student) => {
    setSelectedStudentDetail({
      student,
      attendanceSummary: null,
      attendanceLoading: true,
    });

    try {
      const attRes = await api.get("/attendance", {
        params: { studentId: student._id },
      });
      setSelectedStudentDetail((prev) =>
        prev?.student?._id === student._id
          ? {
              ...prev,
              attendanceSummary: attRes.data?.summary || null,
              attendanceLoading: false,
            }
          : prev
      );
    } catch {
      setSelectedStudentDetail((prev) =>
        prev?.student?._id === student._id
          ? { ...prev, attendanceLoading: false }
          : prev
      );
    }
  };

  return (
    <div className="dashboard-page">

      {/* HEADER */}
      <DashboardHeader
        role="faculty"
        title="Student Lab Management"
        subtitle="Faculty Dashboard"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <HeroBanner
          image={heroFacultyImg}
          badge="Faculty Lab & MCQ Workspace"
          title="Faculty Dashboard"
          subtitle="Create and assign laboratory practicals, review uploaded student work with marks and feedback, conduct MCQ tests, and prepare course study notes with AI."
          actions={
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                className="hero-primary-btn"
                onClick={() => navigate("/faculty/quizzes")}
              >
                Manage MCQ Tests
              </button>
              <button
                type="button"
                className="hero-ghost-btn"
                onClick={() => navigate("/faculty/assistant")}
              >
                Open AI Assistant
              </button>
            </div>
          }
          metrics={[
            { label: "Practicals", value: practicals.length },
            { label: "Submissions", value: totalSubmissionsCount },
            { label: "MCQ Tests", value: quizzes.length },
          ]}
        />

        {/* DASHBOARD STATISTICS */}
        <div className="dashboard-stats">
          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Assigned Subjects</p>
              <span className="stat-icon-badge" aria-hidden="true">
                <BookOpen size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={subjects.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Total Practicals</p>
              <span className="stat-icon-badge is-teal" aria-hidden="true">
                <ClipboardList size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={practicals.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Student Submissions</p>
              <span className="stat-icon-badge" aria-hidden="true">
                <Users size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={totalSubmissionsCount} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Pending Reviews</p>
              <span className="stat-icon-badge is-amber" aria-hidden="true">
                <Clock3 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={pendingReviewsCount} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Approved Submissions</p>
              <span className="stat-icon-badge is-green" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={approvedSubmissionsCount} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Total Students</p>
              <span className="stat-icon-badge is-teal" aria-hidden="true">
                <BadgeCheck size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={students.length} /></h3>
          </TiltStatCard>
        </div>

        {/* QUICK ACTIONS */}
        <MotionCard className="dashboard-card" aria-label="Faculty Quick Actions">
          <div className="section-title-row">
            <h2>
              <Sparkles size={20} className="section-title-icon" aria-hidden="true" />
              <span>Quick Actions</span>
            </h2>
            <button
              type="button"
              className="view-button"
              onClick={loadData}
              disabled={analyticsLoading}
            >
              <RefreshCw
                size={15}
                className={analyticsLoading ? "working-icon-animation" : ""}
                aria-hidden="true"
              />
              <span>{analyticsLoading ? "Refreshing..." : "Refresh Workspace"}</span>
            </button>
          </div>
          <div className="quick-shortcuts-grid">
            <a href="#quick-attendance" className="shortcut-pill-btn">
              <ClipboardCheck size={15} aria-hidden="true" />
              <span>Quick Attendance</span>
            </a>
            <a href="#syllabus-management" className="shortcut-pill-btn">
              <BookOpen size={15} aria-hidden="true" />
              <span>Syllabus Builder</span>
            </a>
            <a href="#reading-analytics" className="shortcut-pill-btn">
              <BarChart3 size={15} aria-hidden="true" />
              <span>Reading Analytics</span>
            </a>
            <a href="#faculty-feedback-results" className="shortcut-pill-btn">
              <MessageSquareText size={15} aria-hidden="true" />
              <span>Feedback Results</span>
            </a>
            <a href="#my-profile-photo" className="shortcut-pill-btn">
              <Camera size={15} aria-hidden="true" />
              <span>My Photo</span>
            </a>
            <a href="#authorized-student-photos" className="shortcut-pill-btn">
              <Users size={15} aria-hidden="true" />
              <span>Class Photos ({authorizedStudentPhotos.length})</span>
            </a>
            <a href="#assigned-subjects" className="shortcut-pill-btn">
              <BookOpen size={15} aria-hidden="true" />
              <span>My Subjects ({subjects.length})</span>
            </a>
            <a href="#create-practical-section" className="shortcut-pill-btn">
              <FilePlus2 size={15} aria-hidden="true" />
              <span>Create Practical</span>
            </a>
            <a href="#create-student-section" className="shortcut-pill-btn">
              <UserPlus size={15} aria-hidden="true" />
              <span>Add Student</span>
            </a>
            <a href="#practical-assignments" className="shortcut-pill-btn">
              <ClipboardList size={15} aria-hidden="true" />
              <span>My Practicals ({practicals.length})</span>
            </a>
            <a href="#student-submissions" className="shortcut-pill-btn">
              <Clock3 size={15} aria-hidden="true" />
              <span>Pending Reviews ({pendingReviewsCount})</span>
            </a>
            <button
              type="button"
              className="shortcut-pill-btn"
              onClick={() => navigate("/faculty/quizzes")}
            >
              <Trophy size={15} aria-hidden="true" />
              <span>MCQ Tests ({quizzes.length})</span>
            </button>
            <button
              type="button"
              className="shortcut-pill-btn"
              onClick={() => navigate("/faculty/assistant")}
            >
              <Sparkles size={15} aria-hidden="true" />
              <span>AI Assistant</span>
            </button>
          </div>
        </MotionCard>

        {/* FACULTY PROFILE PHOTO */}
        <MotionCard id="my-profile-photo" className="dashboard-card">
          <ProfilePhotoCard
            title="My Faculty Profile Photo"
            subtitle="Upload, preview before saving, replace, or remove your faculty profile photo displayed across the header and profile."
          />
        </MotionCard>

        {/* DEPARTMENT & ASSIGNED SUBJECTS (CLICK TO VIEW DETAILS) */}
        <MotionCard id="assigned-subjects" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <BookOpen size={20} className="section-title-icon" aria-hidden="true" />
                <span>Assigned Subjects &amp; Department Info ({subjects.length})</span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Department(s): {facultyDepartments.length ? facultyDepartments.join(", ") : "General"} · Click any subject to view practicals and attendance overview.
              </small>
            </div>
          </div>

          {subjects.length === 0 ? (
            <p className="empty-state">
              No subjects assigned yet. Contact Admin to assign subjects to your account.
            </p>
          ) : (
            <div className="department-cards-grid">
              {subjects.map((sub) => {
                const subPracticals = practicals.filter(
                  (p) => String(p.subjectId?._id || p.subjectId) === String(sub._id)
                );
                return (
                  <button
                    key={sub._id}
                    type="button"
                    className="department-card"
                    onClick={() => setSelectedSubjectDetail(sub)}
                  >
                    <div className="department-card-head">
                      <strong>
                        {sub.name} ({sub.subjectCode})
                      </strong>
                      <Eye size={15} aria-hidden="true" />
                    </div>
                    <div className="department-card-stats">
                      <span>{sub.department || "General"}</span>
                      <span>Semester {sub.semester || 1}</span>
                      <span>{subPracticals.length} Practical(s)</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </MotionCard>

        <AIStudyPromoCard role="faculty" />

        {/* THREE EDUCATIONAL LAB VISUAL CARDS */}
        <DashboardVisualShowcase />

        {/* LIVE HIGHLIGHTS: ACTIVE DEADLINES & RECENT STUDENT ACTIVITIES */}
        <MotionCard className="highlights-grid" aria-label="Faculty Highlights">
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Active Practical Deadlines</h3>
            {practicals.length === 0 ? (
              <p className="empty-state">No practical assignments created yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {practicals.slice(0, 5).map((item) => (
                  <div key={item._id} className="activity-timeline-item">
                    <span className="activity-dot is-teal" />
                    <div className="activity-body">
                      <strong>{item.title}</strong>
                      <small>
                        {item.subjectId?.name || "Subject"} · Due:{" "}
                        {item.dueDate
                          ? new Date(item.dueDate).toLocaleDateString()
                          : "No deadline"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Recent Student Activities</h3>
            {recentStudentActivities.length === 0 ? (
              <p className="empty-state">No student submission or MCQ activities yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {recentStudentActivities.map((activity) => (
                  <div key={activity.id} className="activity-timeline-item">
                    <span className={`activity-dot ${activity.dotClass}`.trim()} />
                    <div className="activity-body">
                      <strong>{activity.title}</strong>
                      <small>
                        {activity.detail}
                        {activity.date
                          ? ` · ${new Date(activity.date).toLocaleDateString()}`
                          : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionCard>

        {/* FACULTY MCQ ANALYTICS */}
        <MotionCard id="mcq-analytics" className="dashboard-card" style={{ marginTop: "20px" }}>
          <div className="section-title-row" style={{ alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <BarChart3 size={22} /> MCQ Analytics
              </h2>
              <p style={{ margin: "5px 0 0", color: "var(--text-secondary, #64748b)" }}>
                Performance from your own MCQ tests. Pass rate uses the 50% threshold.
              </p>
            </div>
            <div className="practical-actions">
              <button
                type="button"
                className="view-button"
                onClick={loadData}
                disabled={analyticsLoading}
              >
                <RefreshCw
                  size={15}
                  className={analyticsLoading ? "working-icon-animation" : ""}
                  aria-hidden="true"
                />
                <span>{analyticsLoading ? "Refreshing..." : "Refresh Analytics"}</span>
              </button>
              <button
                type="button"
                className="view-button"
                onClick={downloadFacultyAnalyticsPdf}
                disabled={analyticsLoading}
              >
                <Download size={16} />
                <span>Download Analytics PDF</span>
              </button>
            </div>
          </div>

          {analyticsError && (
            <div className="dashboard-error" style={{ marginTop: "12px" }}>
              {analyticsError}
            </div>
          )}

          <div className="dashboard-stats" style={{ marginTop: "18px" }}>
            <div className="dashboard-card">
              <h3><AnimatedCounter value={quizzes.length} /></h3>
              <p>My MCQ Tests</p>
            </div>
            <div className="dashboard-card">
              <h3><AnimatedCounter value={quizAttempts.length} /></h3>
              <p>Total Attempts</p>
            </div>
            <div className="dashboard-card">
              <h3><AnimatedCounter value={uniqueAttemptedStudents} /></h3>
              <p>Students Attempted</p>
            </div>
            <div className="dashboard-card">
              <h3><AnimatedCounter value={averageScore} decimals={1} suffix="%" /></h3>
              <p>Average Score</p>
            </div>
            <div className="dashboard-card">
              <h3><AnimatedCounter value={passPercentage} decimals={1} suffix="%" /></h3>
              <p>Pass Rate (≥50%)</p>
            </div>
          </div>

          {analyticsLoading && (
            <p style={{ color: "var(--text-secondary, #64748b)" }}>
              Loading your MCQ analytics...
            </p>
          )}

          {!analyticsLoading && (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 260px), 1fr))", gap: "16px", marginTop: "20px" }}>
              <div style={{ border: "1px solid var(--border-color, #e2e8f0)", borderRadius: "12px", padding: "16px" }}>
                <h3 style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: 0 }}>
                  <TrendingUp size={18} /> Monthly Test Activity
                </h3>
                <p style={{ fontSize: "12px", color: "var(--text-secondary, #64748b)" }}>
                  Completed submissions in the last six calendar months.
                </p>
                <div style={{ display: "flex", alignItems: "end", gap: "10px", minHeight: "150px", paddingTop: "12px" }}>
                  {monthBuckets.map((month) => {
                    const maxCount = Math.max(1, ...monthBuckets.map((item) => item.count));
                    const barHeight = month.count === 0 ? 4 : Math.max(10, (month.count / maxCount) * 105);
                    return (
                      <div key={month.key} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: "6px" }}>
                        <strong style={{ fontSize: "11px" }}>
                          <AnimatedCounter value={month.count} duration={0.65} />
                        </strong>
                        <motion.div
                          initial={{ scaleY: 0, opacity: 0.4 }}
                          whileInView={{ scaleY: 1, opacity: 1 }}
                          viewport={{ once: true, amount: "some" }}
                          transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
                          title={`${month.label}: ${month.count} completed attempts`}
                          style={{
                            width: "100%",
                            maxWidth: "34px",
                            height: `${barHeight}px`,
                            background: "linear-gradient(180deg, #4f46e5, #0ea5e9)",
                            borderRadius: "6px 6px 2px 2px",
                            transformOrigin: "bottom",
                          }}
                        />
                        <small style={{ color: "var(--text-secondary, #64748b)" }}>{month.label}</small>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div style={{ border: "1px solid var(--border-color, #e2e8f0)", borderRadius: "12px", padding: "16px" }}>
                <h3 style={{ display: "flex", alignItems: "center", gap: "8px", marginTop: 0 }}>
                  <BarChart3 size={18} /> Subject-wise Average
                </h3>
                {subjectPerformance.length === 0 ? (
                  <p style={{ color: "var(--text-secondary, #64748b)" }}>No subject data available yet.</p>
                ) : (
                  <div style={{ display: "grid", gap: "14px", marginTop: "16px" }}>
                    {subjectPerformance.map((item) => (
                      <div key={item.subject}>
                        <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", marginBottom: "6px" }}>
                          <strong style={{ fontSize: "13px" }}>{item.subject}</strong>
                          <span style={{ fontSize: "12px" }}>
                            <AnimatedCounter value={item.average} decimals={1} suffix="%" duration={0.7} />
                          </span>
                        </div>
                        <div style={{ height: "9px", borderRadius: "10px", background: "var(--color-border)", overflow: "hidden" }}>
                          <motion.div
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={{ once: true, amount: "some" }}
                            transition={{ duration: 0.65, ease: [0.16, 1, 0.3, 1] }}
                            style={{
                              height: "100%",
                              width: `${Math.min(100, Math.max(0, item.average))}%`,
                              background: "linear-gradient(90deg, #14b8a6, #0ea5e9)",
                              borderRadius: "10px",
                              transformOrigin: "left",
                            }}
                          />
                        </div>
                        <small style={{ color: "var(--text-secondary, #64748b)" }}>{item.attempts} completed attempt(s)</small>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          <div style={{ marginTop: "22px" }}>
            <h3 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <Trophy size={19} /> Top Performing Students
            </h3>
            {topStudents.length === 0 ? (
              <p className="empty-state">No completed MCQ attempts are available for ranking.</p>
            ) : (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th style={{ minWidth: "60px" }}>Rank</th>
                      <th style={{ minWidth: "150px" }}>Student</th>
                      <th style={{ minWidth: "130px" }}>Enrollment</th>
                      <th style={{ minWidth: "160px" }}>Completed Attempts</th>
                      <th style={{ minWidth: "120px" }}>Average Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {topStudents.map((student, index) => (
                      <tr key={`${student.name}-${student.enrollment}-${index}`}>
                        <td>{index + 1}</td>
                        <td>{student.name}</td>
                        <td>{student.enrollment}</td>
                        <td>{student.attempts}</td>
                        <td><strong>{student.average.toFixed(1)}%</strong></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <p style={{ fontSize: "12px", color: "var(--text-secondary, #64748b)", marginTop: "14px" }}>
            Analytics includes only quizzes and results accessible to the signed-in faculty account. In-progress attempts are counted in Total Attempts but excluded from score, pass-rate, monthly completion and ranking calculations.
          </p>
        </MotionCard>

        {/* MONTHLY STUDENT FEEDBACK RESULTS */}
        <FacultyFeedbackResultsPanel />

        {/* ERROR MESSAGE */}
        {error && (
          <div className="dashboard-error">
            {error}
          </div>
        )}

        {/* SUCCESS MESSAGE */}
        {message && (
          <div className="dashboard-success">
            <CheckCircle2
              className="success-message-icon success-icon-animation"
              aria-hidden="true"
            />

            <span>
              {message.replace(/^✅\s*/, "")}
            </span>
          </div>
        )}

        {/* CREATE PRACTICAL AND CREATE STUDENT USER */}
        <div className="dashboard-grid">
          {/* CREATE PRACTICAL */}
          <MotionCard id="create-practical-section" className="dashboard-card">

            <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <FilePlus2 size={20} className="section-title-icon" aria-hidden="true" />
              <span>Create Practical</span>
            </h2>

          <form
            onSubmit={createPractical}
            className="dashboard-form"
          >

            <label>Practical Title</label>

            <input
              type="text"
              placeholder="Enter Practical Title"
              value={form.title}
              onChange={(e) =>
                setForm({
                  ...form,
                  title: e.target.value,
                })
              }
              required
            />

            <label>Description</label>

            <textarea
              placeholder="Enter Practical Description"
              value={form.description}
              onChange={(e) =>
                setForm({
                  ...form,
                  description: e.target.value,
                })
              }
              required
            />

            <label>Select Subject</label>

            <select
              value={form.subjectId}
              onChange={(e) =>
                setForm({
                  ...form,
                  subjectId: e.target.value,
                })
              }
              required
            >
              <option value="">Select Subject</option>

              {subjects.map((subject) => (
                <option
                  key={subject._id}
                  value={subject._id}
                >
                  {subject.name} ({subject.subjectCode})
                </option>
              ))}

            </select>

            <label>
              Assign Students (Hold Ctrl to select multiple)
            </label>

            <select
              className="student-multiselect"
              multiple
              value={form.assignedStudents}
              onChange={(e) =>
                setForm({
                  ...form,
                  assignedStudents: Array.from(
                    e.target.selectedOptions,
                    (option) => option.value
                  ),
                })
              }
              required
              size={5}
            >

              {students.map((student) => (
                <option
                  key={student._id}
                  value={student._id}
                >
                  {student.name} -{" "}
                  {student.enrollmentNumber || student.email}
                </option>
              ))}

            </select>

            <small>
              Selected Students:{" "}
              {form.assignedStudents.length}
            </small>

            {students.length === 0 && (
              <p>No students registered yet.</p>
            )}

            <label>Submission Deadline</label>

            <input
              type="datetime-local"
              value={form.dueDate}
              onChange={(e) =>
                setForm({
                  ...form,
                  dueDate: e.target.value,
                })
              }
              required
            />

            <label>Maximum Marks</label>

            <input
              type="number"
              min="1"
              placeholder="Maximum Marks"
              value={form.maxMarks}
              onChange={(e) =>
                setForm({
                  ...form,
                  maxMarks: e.target.value,
                })
              }
              required
            />

            <button
              type="submit"
              disabled={
                loading ||
                !subjects.length ||
                !students.length
              }
            >
              {loading ? (
                <>
                  <LoaderCircle size={16} className="working-icon-animation" aria-hidden="true" />
                  <span>Creating...</span>
                </>
              ) : (
                <>
                  <FilePlus2 size={16} aria-hidden="true" />
                  <span>Create Practical</span>
                </>
              )}
            </button>

          </form>

          </MotionCard>

          {/* CREATE STUDENT USER */}
          <CreateStudentCard
            id="create-student-section"
            title="Create Student User"
            subtitle="Create student login credentials so new students can sign in directly."
            onCreated={async () => {
              await loadData();
            }}
          />
        </div>

        {/* QUICK ATTENDANCE MODULE */}
        <QuickAttendancePanel
          subjects={subjects}
          practicals={practicals}
          students={students}
        />

        {/* SYLLABUS BUILDER & READING ANALYTICS */}
        <SyllabusManagerPanel
          role="faculty"
          subjects={subjects}
          students={students}
        />

        {/* REGISTERED STUDENTS */}
        <MotionCard className="dashboard-card">
          <div className="section-title-row">
            <h2>
              <Users size={20} className="section-title-icon" aria-hidden="true" />
              <span>Registered Students ({filteredStudents.length})</span>
            </h2>
            <small style={{ color: "var(--color-muted)" }}>
              Click any student row to inspect permitted academic &amp; lab details.
            </small>
          </div>

          <div className="filter-toolbar">
            <div className="filter-search-wrap">
              <Search size={15} className="filter-search-icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search student name, email, enrollment, or department..."
                value={studentSearch}
                onChange={(e) => setStudentSearch(e.target.value)}
                aria-label="Filter registered students"
              />
            </div>
            <select
              value={studentDeptFilter}
              onChange={(e) => setStudentDeptFilter(e.target.value)}
              aria-label="Filter students by department"
            >
              <option value="">All Departments</option>
              {studentDepartments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {filteredStudents.length === 0 ? (
            <p className="empty-state">
              {students.length === 0
                ? "No students created yet. Use Create Student User above."
                : "No students match your current filter."}
            </p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: "150px" }}>Name</th>
                    <th style={{ minWidth: "190px" }}>Email</th>
                    <th style={{ minWidth: "130px" }}>Enrollment No.</th>
                    <th style={{ minWidth: "120px" }}>Department</th>
                    <th style={{ minWidth: "95px" }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedStudents.map((student) => (
                    <tr
                      key={student._id}
                      className="clickable-row"
                      onClick={() => openStudentDetail(student)}
                    >
                      <td>
                        <div className="table-user-cell">
                          <UserAvatar
                            src={authorizedPhotoById.get(String(student._id)) || ""}
                            name={student.name}
                            size={34}
                            onClick={
                              authorizedPhotoById.has(String(student._id))
                                ? (e) => {
                                    e.stopPropagation();
                                    setPhotoPreviewUser({
                                      ...student,
                                      profilePhoto:
                                        authorizedPhotoById.get(String(student._id)) || "",
                                    });
                                  }
                                : undefined
                            }
                          />
                          <strong>{student.name}</strong>
                        </div>
                      </td>
                      <td>{student.email}</td>
                      <td>{student.enrollmentNumber || "N/A"}</td>
                      <td>{student.department || "N/A"}</td>
                      <td>
                        <button
                          type="button"
                          className="view-button"
                          style={{ minHeight: 32, padding: "5px 10px", fontSize: 12 }}
                          onClick={(e) => {
                            e.stopPropagation();
                            openStudentDetail(student);
                          }}
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <PaginationControls
            page={safeStudentPage}
            totalPages={totalStudentPages}
            totalItems={filteredStudents.length}
            pageSize={TABLE_PAGE_SIZE}
            onPageChange={setStudentPage}
            itemLabel="students"
          />
        </MotionCard>

        {/* AUTHORIZED CLASS STUDENT CARDS (3D FLIP: MARKS & ATTENDANCE) */}
        <MotionCard id="authorized-student-photos" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Camera size={20} className="section-title-icon" aria-hidden="true" />
                <span>
                  Student Cards — Marks, Attendance &amp; Photos ({filteredAuthorizedPhotoStudents.length})
                </span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Scoped to students enrolled in your assigned subjects, practicals, quizzes, or lab attendance. Click any card to flip 3D and view marks &amp; attendance.
              </small>
            </div>
          </div>

          <div className="filter-toolbar">
            <div className="filter-search-wrap">
              <Search size={15} className="filter-search-icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search class students by name, enrollment number, or department..."
                value={authorizedPhotoSearch}
                onChange={(e) => setAuthorizedPhotoSearch(e.target.value)}
                aria-label="Filter authorized class student photos"
              />
            </div>
          </div>

          {filteredAuthorizedPhotoStudents.length === 0 ? (
            <p className="empty-state">
              {authorizedStudentPhotos.length === 0
                ? "No students are linked to your assigned subjects, practicals, quizzes, or attendance yet."
                : "No authorized class students match your search."}
            </p>
          ) : (
            <>
              <div className="slwm-flip-grid">
                {paginatedAuthorizedStudents.map((st) => {
                  const metrics = studentMetricsMap.get(String(st._id));
                  return (
                    <StudentFlipCard
                      key={st._id}
                      title={st.name}
                      subtitle={st.enrollmentNumber || "No Enrollment No."}
                      metaLine={st.department || "General"}
                      avatarSrc={st.profilePhoto}
                      avatarName={st.name}
                      practicalText={metrics?.practicalText || "No reviewed labs"}
                      mcqText={metrics?.mcqText || "No MCQ scores"}
                      attendancePctText={metrics?.attendancePctText || "0%"}
                      attendanceDetail={metrics?.attendanceDetail || "0/0 sessions"}
                      onPreviewPhoto={() => setPhotoPreviewUser(st)}
                      onViewDetails={() => openStudentDetail(st)}
                    />
                  );
                })}
              </div>
              <PaginationControls
                page={safePhotoCardPage}
                totalPages={totalPhotoCardPages}
                totalItems={filteredAuthorizedPhotoStudents.length}
                pageSize={CARD_PAGE_SIZE}
                onPageChange={setPhotoCardPage}
                itemLabel="student cards"
              />
            </>
          )}
        </MotionCard>

        {/* MY PRACTICALS */}
        <MotionCard id="practical-assignments" className="dashboard-card">
          <div className="section-title-row">
            <h2>
              <BookOpen size={20} className="section-title-icon" aria-hidden="true" />
              <span>My Practicals ({practicals.length})</span>
            </h2>
          </div>

          {practicals.map((item) => (
            <div
              className="practical-item"
              key={item._id}
            >
              <div className="practical-info">
                <h3>{item.title}</h3>
                <p>{item.description}</p>
                <small>
                  Subject: {item.subjectId?.name || "N/A"}
                  {" | "}
                  Marks: {item.maxMarks}
                  {" | "}
                  Assigned Students:{" "}
                  {item.assignedStudents?.length || 0}
                  {item.dueDate
                    ? ` | Due: ${new Date(item.dueDate).toLocaleDateString()}`
                    : ""}
                </small>
              </div>

              <div className="practical-actions practical-card-actions">
                <button
                  type="button"
                  className="view-button"
                  onClick={() => viewSubmissions(item._id)}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>View Submissions</span>
                </button>

                <button
                  type="button"
                  className="edit-button"
                  onClick={() => startEditPractical(item)}
                >
                  <Pencil size={15} aria-hidden="true" />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  className="danger-button"
                  onClick={() => deletePractical(item._id)}
                >
                  <Trash2 size={15} aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          ))}

          {!practicals.length && (
            <p className="empty-state">No practicals created yet.</p>
          )}
        </MotionCard>

        {/* STUDENT SUBMISSIONS */}
        <MotionCard id="student-submissions" className="dashboard-card">

          <div className="section-title-row">
            <h2>
              <ClipboardList
                className="section-title-icon submissions-heading-icon"
                aria-hidden="true"
              />
              Student Submissions
            </h2>

            <span className="submission-section-badge">
              <BadgeCheck size={15} aria-hidden="true" />
              {selectedPracticalId ? (
                <>
                  <AnimatedCounter value={submissions.length} duration={0.5} /> submissions
                </>
              ) : (
                <>
                  <AnimatedCounter value={totalSubmissionsCount} duration={0.5} /> total received
                </>
              )}
            </span>
          </div>

          {!selectedPracticalId && (
            <p className="empty-state">
              Select View Submissions from a practical above.
            </p>
          )}

          {selectedPracticalId && (
            <p>
              Selected Practical:{" "}
              {selectedPractical?.title || "Practical"}
            </p>
          )}

          {loading && (
            <p className="loading-message submissions-loading-message">
              <LoaderCircle
                className="working-icon-animation"
                size={18}
                aria-hidden="true"
              />
              Loading student submissions...
            </p>
          )}

          {selectedPracticalId &&
            !loading &&
            submissions.length === 0 && (
              <div className="empty-state">
                <ClipboardList
                  className="empty-state-icon"
                  aria-hidden="true"
                />
                <p>No submissions received yet.</p>
              </div>
            )}

          {paginatedSubmissions.map((item) => (
            <div
              className="submission-item"
              key={item._id}
            >

              {/* STUDENT DETAILS */}
              <div className="submission-details">

                <div className="table-user-cell" style={{ marginBottom: 6 }}>
                  <UserAvatar
                    src={item.studentId?.profilePhoto}
                    name={item.studentId?.name}
                    size={42}
                    onClick={
                      item.studentId
                        ? () => setPhotoPreviewUser(item.studentId)
                        : undefined
                    }
                  />
                  <h3 style={{ margin: 0 }}>
                    {item.studentId?.name || "Student"}
                  </h3>
                </div>

                <p>
                  Email: {item.studentId?.email || "N/A"}
                </p>

                <p>
                  Enrollment:{" "}
                  {item.studentId?.enrollmentNumber || "N/A"}
                </p>

                <p>
                  Status:{" "}
                  <span
                    className={`status-badge ${String(
                      item.status || "pending"
                    ).toLowerCase()}`}
                  >
                    {String(
                      item.status || "pending"
                    ).toLowerCase() === "reviewed" ? (
                      <CheckCircle2
                        className="submission-status-icon success-icon-animation"
                        aria-hidden="true"
                      />
                    ) : String(
                      item.status || "pending"
                    ).toLowerCase() === "submitted" ? (
                      <LoaderCircle
                        className="submission-status-icon working-icon-animation"
                        aria-hidden="true"
                      />
                    ) : (
                      <Clock3
                        className="submission-status-icon pending-icon-animation"
                        aria-hidden="true"
                      />
                    )}

                    {item.status || "pending"}
                  </span>
                </p>

                <p>
                  Submitted:{" "}
                  {item.submittedAt
                    ? new Date(item.submittedAt).toLocaleString()
                    : "N/A"}
                </p>

                {/* FILE INFORMATION */}
                <div className="file-information">

                  {/* PDF FILE */}
                  <div className="download-file-row">

                    <div>
                      <strong>PDF File</strong>

                      <p>
                        {item.pdfFile?.originalName ||
                          "Not available"}
                      </p>
                    </div>

                    <button
                      type="button"
                      className="download-button"
                      disabled={
                        !item.pdfFile?.filename ||
                        downloadLoading === `${item._id}-pdf`
                      }
                      onClick={() =>
                        downloadFile(
                          item._id,
                          "pdf",
                          item.pdfFile?.originalName
                        )
                      }
                    >
                      {downloadLoading === `${item._id}-pdf`
                        ? "Downloading..."
                        : "Download PDF"}
                    </button>

                  </div>

                  {/* STUDENT UPLOADED IMAGES */}
                  <div className="student-uploaded-images">

                    <strong>
                      Student Practical Images (
                      {item.imageFiles?.length || 0})
                    </strong>

                    {!item.imageFiles?.length ? (
                      <p>No images uploaded.</p>
                    ) : (
                      <div className="uploaded-image-list">

                        {item.imageFiles.map((image, index) => {
                          const previewKey =
                            `${item._id}-${index}`;

                          const downloadKey =
                            `${item._id}-image-${index}`;

                          return (
                            <div
                              className="uploaded-image-item"
                              key={`${image.filename}-${index}`}
                            >

                              <div>
                                <strong>
                                  Image {index + 1}
                                </strong>

                                <p>
                                  {image.originalName ||
                                    "Practical Image"}
                                </p>
                              </div>

                              <div className="uploaded-image-actions">

                                <button
                                  type="button"
                                  className="download-button"
                                  disabled={
                                    previewLoading === previewKey
                                  }
                                  onClick={() =>
                                    openImagePreview(
                                      item._id,
                                      index,
                                      image.originalName
                                    )
                                  }
                                >
                                  {previewLoading === previewKey
                                    ? "Loading..."
                                    : "Preview"}
                                </button>

                                <button
                                  type="button"
                                  className="download-button"
                                  disabled={
                                    downloadLoading === downloadKey
                                  }
                                  onClick={() =>
                                    downloadFile(
                                      item._id,
                                      "image",
                                      image.originalName,
                                      index
                                    )
                                  }
                                >
                                  {downloadLoading === downloadKey
                                    ? "Downloading..."
                                    : "Download"}
                                </button>

                              </div>

                            </div>
                          );
                        })}

                      </div>
                    )}

                  </div>

                </div>

                {/* CURRENT REVIEW */}
                <div className="current-review">

                  <p>
                    <strong>Current Marks:</strong>{" "}
                    {item.marks ?? "Not reviewed"}
                  </p>

                  <p>
                    <strong>Current Feedback:</strong>{" "}
                    {item.feedback || "No feedback yet"}
                  </p>

                </div>

              </div>

              {/* REVIEW FORM */}
              <div className="submission-review">

                <h3>Review Student Work</h3>

                <label>Enter Marks</label>

                <input
                  type="number"
                  min="0"
                  max={selectedPractical?.maxMarks || 10}
                  placeholder={`Out of ${selectedPractical?.maxMarks || 10
                    }`}
                  value={reviewData[item._id]?.marks ?? ""}
                  onChange={(e) =>
                    setReviewData({
                      ...reviewData,
                      [item._id]: {
                        ...reviewData[item._id],
                        marks: e.target.value,
                      },
                    })
                  }
                />

                <label>Faculty Feedback</label>

                <textarea
                  placeholder="Write feedback for student..."
                  value={reviewData[item._id]?.feedback ?? ""}
                  onChange={(e) =>
                    setReviewData({
                      ...reviewData,
                      [item._id]: {
                        ...reviewData[item._id],
                        feedback: e.target.value,
                      },
                    })
                  }
                />

                <button
                  type="button"
                  className="review-submit-btn"
                  disabled={reviewLoadingId === item._id}
                  onClick={() => submitReview(item._id)}
                >
                  {reviewLoadingId === item._id
                    ? "Saving..."
                    : "Submit Marks & Feedback"}
                </button>

              </div>

            </div>
          ))}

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

      {/* IMAGE PREVIEW MODAL */}
      <AnimatePresence>
        {previewImageUrl && (
          <motion.div
            className="image-preview-overlay"
            style={{ perspective: 1100 }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={closeImagePreview}
          >
            <motion.div
              className="image-preview-modal"
              initial={{ opacity: 0, scale: 0.94, rotateX: 8, y: 12 }}
              animate={{ opacity: 1, scale: 1, rotateX: 0, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, rotateX: 4, y: 8 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="image-preview-header">
                <h3>{previewImageName}</h3>

                <button
                  type="button"
                  className="modal-close"
                  onClick={closeImagePreview}
                  aria-label="Close image preview"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <img
                src={previewImageUrl}
                alt={previewImageName}
                decoding="async"
                className="image-preview-full"
              />

              <button
                type="button"
                className="download-button"
                onClick={closeImagePreview}
              >
                <X size={16} aria-hidden="true" />
                <span>Close Preview</span>
              </button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* EDIT PRACTICAL MODAL */}
      <MotionModal
        open={Boolean(editingPracticalId)}
        onClose={() => {
          if (!editSaving) cancelEditPractical();
        }}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Edit Practical"
      >
        <div className="admin-modal-header">
          <div>
            <h2>Edit Practical</h2>
            <p>
              Update practical details and student assignments.
            </p>
          </div>

          <button
            type="button"
            className="modal-close"
            onClick={cancelEditPractical}
            disabled={editSaving}
            aria-label="Close edit practical modal"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <form
          onSubmit={updatePractical}
          className="dashboard-form"
        >

              <label>Practical Title</label>

              <input
                type="text"
                value={editPracticalForm.title}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    title: e.target.value,
                  })
                }
                required
              />

              <label>Description</label>

              <textarea
                value={editPracticalForm.description}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    description: e.target.value,
                  })
                }
                required
              />

              <label>Select Subject</label>

              <select
                value={editPracticalForm.subjectId}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    subjectId: e.target.value,
                  })
                }
                required
              >
                <option value="">Select Subject</option>

                {subjects.map((subject) => (
                  <option
                    key={subject._id}
                    value={subject._id}
                  >
                    {subject.name} ({subject.subjectCode})
                  </option>
                ))}

              </select>

              <label>
                Assign Students (Hold Ctrl to select multiple)
              </label>

              <select
                className="student-multiselect"
                multiple
                size={5}
                value={editPracticalForm.assignedStudents}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    assignedStudents: Array.from(
                      e.target.selectedOptions,
                      (option) => option.value
                    ),
                  })
                }
              >

                {students.map((student) => (
                  <option
                    key={student._id}
                    value={student._id}
                  >
                    {student.name} -{" "}
                    {student.enrollmentNumber || student.email}
                  </option>
                ))}

              </select>

              <small>
                Selected Students:{" "}
                {editPracticalForm.assignedStudents.length}
              </small>

              <label>Submission Deadline</label>

              <input
                type="datetime-local"
                value={editPracticalForm.dueDate}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    dueDate: e.target.value,
                  })
                }
                required
              />

              <label>Maximum Marks</label>

              <input
                type="number"
                min="1"
                value={editPracticalForm.maxMarks}
                onChange={(e) =>
                  setEditPracticalForm({
                    ...editPracticalForm,
                    maxMarks: e.target.value,
                  })
                }
                required
              />

              <div className="admin-modal-actions">
                <button
                  type="button"
                  className="cancel-button"
                  onClick={cancelEditPractical}
                  disabled={editSaving}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  className="edit-button"
                  disabled={editSaving}
                >
                  {editSaving ? (
                    <>
                      <LoaderCircle size={15} className="working-icon-animation" aria-hidden="true" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <>
                      <Save size={15} aria-hidden="true" />
                      <span>Save Changes</span>
                    </>
                  )}
                </button>
              </div>
            </form>
      </MotionModal>

      {/* PERMITTED STUDENT DETAILS MODAL (FACULTY ACCESS) */}
      <MotionModal
        open={Boolean(selectedStudentDetail)}
        onClose={() => setSelectedStudentDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Student Academic Details"
      >
        {selectedStudentDetail?.student && (() => {
          const st = selectedStudentDetail.student;
          const stSubs = allPracticalSubmissions.filter(
            (sub) => String(sub.studentId?._id || sub.studentId) === String(st._id)
          );
          const assignedCount = practicals.filter((p) =>
            (p.assignedStudents || []).some(
              (id) => String(id?._id || id) === String(st._id)
            )
          ).length;

          return (
            <div>
              <div className="admin-modal-header">
                <div className="table-user-cell">
                  <UserAvatar
                    src={authorizedPhotoById.get(String(st._id)) || ""}
                    name={st.name}
                    size={54}
                    onClick={
                      authorizedPhotoById.has(String(st._id))
                        ? () =>
                            setPhotoPreviewUser({
                              ...st,
                              profilePhoto:
                                authorizedPhotoById.get(String(st._id)) || "",
                            })
                        : undefined
                    }
                  />
                  <div>
                    <h2>{st.name}</h2>
                    <p>{st.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedStudentDetail(null)}
                  aria-label="Close student details"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              <div className="detail-grid">
                <div className="detail-field-card">
                  <small>
                    <Mail size={13} aria-hidden="true" /> Email
                  </small>
                  <strong>{st.email || "N/A"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <GraduationCap size={13} aria-hidden="true" /> Enrollment No.
                  </small>
                  <strong>{st.enrollmentNumber || "N/A"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <Building2 size={13} aria-hidden="true" /> Department
                  </small>
                  <strong>{st.department || "Not assigned"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <ClipboardList size={13} aria-hidden="true" /> Assigned Practicals
                  </small>
                  <strong>{assignedCount}</strong>
                </div>
              </div>

              {selectedStudentDetail.attendanceLoading ? (
                <p style={{ marginTop: 14, color: "var(--color-muted)" }}>
                  Loading lab attendance for your subjects...
                </p>
              ) : selectedStudentDetail.attendanceSummary ? (
                <div className="quiz-review-summary-grid" style={{ marginTop: 14 }}>
                  <div className="quiz-review-stat">
                    <small>Attendance Sessions</small>
                    <strong>{selectedStudentDetail.attendanceSummary.totalRecords}</strong>
                  </div>
                  <div className="quiz-review-stat">
                    <small>Present</small>
                    <strong style={{ color: "#10b981" }}>
                      {selectedStudentDetail.attendanceSummary.presentCount}
                    </strong>
                  </div>
                  <div className="quiz-review-stat">
                    <small>Absent</small>
                    <strong style={{ color: "#ef4444" }}>
                      {selectedStudentDetail.attendanceSummary.absentCount}
                    </strong>
                  </div>
                  <div className="quiz-review-stat">
                    <small>Attendance %</small>
                    <strong>
                      {selectedStudentDetail.attendanceSummary.attendancePercentage}%
                    </strong>
                  </div>
                </div>
              ) : null}

              <h3 style={{ marginTop: 16 }}>
                Practical Submissions ({stSubs.length})
              </h3>
              {stSubs.length === 0 ? (
                <p className="empty-state">
                  No submissions from this student in your practicals yet.
                </p>
              ) : (
                <div className="activity-timeline-list">
                  {stSubs.map((sub) => (
                    <div key={sub._id} className="activity-timeline-item">
                      <span
                        className={`activity-dot ${
                          String(sub.status).toLowerCase() === "reviewed"
                            ? "is-teal"
                            : "is-amber"
                        }`}
                      />
                      <div className="activity-body">
                        <strong>{sub.practicalTitle || "Practical"}</strong>
                        <small>
                          Status: {sub.status || "submitted"}
                          {sub.marks !== undefined && sub.marks !== null
                            ? ` · Marks: ${sub.marks}`
                            : ""}
                          {sub.feedback ? ` · Feedback: ${sub.feedback}` : ""}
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
                  onClick={() => setSelectedStudentDetail(null)}
                >
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </MotionModal>

      {/* ASSIGNED SUBJECT DETAILS MODAL */}
      <MotionModal
        open={Boolean(selectedSubjectDetail)}
        onClose={() => setSelectedSubjectDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Assigned Subject Details"
      >
        {selectedSubjectDetail && (() => {
          const linkedPracticals = practicals.filter(
            (p) =>
              String(p.subjectId?._id || p.subjectId) ===
              String(selectedSubjectDetail._id)
          );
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
                  <small>Semester</small>
                  <strong>{selectedSubjectDetail.semester || 1}</strong>
                </div>
                <div className="detail-field-card">
                  <small>Practicals Created</small>
                  <strong>{linkedPracticals.length}</strong>
                </div>
              </div>

              <h3 style={{ marginTop: 16 }}>
                Practicals in {selectedSubjectDetail.subjectCode}
              </h3>
              {linkedPracticals.length === 0 ? (
                <p className="empty-state">No practicals created under this subject yet.</p>
              ) : (
                <div className="activity-timeline-list">
                  {linkedPracticals.map((p) => (
                    <div key={p._id} className="activity-timeline-item">
                      <span className="activity-dot is-teal" />
                      <div className="activity-body">
                        <strong>{p.title}</strong>
                        <small>
                          Max Marks: {p.maxMarks} · Assigned:{" "}
                          {p.assignedStudents?.length || 0} student(s)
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

      <PhotoPreviewModal
        open={Boolean(photoPreviewUser)}
        onClose={() => setPhotoPreviewUser(null)}
        user={photoPreviewUser}
      />

    </div>
  );
};

export default FacultyDashboard;