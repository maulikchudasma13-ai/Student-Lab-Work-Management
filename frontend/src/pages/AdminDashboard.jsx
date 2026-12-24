
import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  Award,
  BarChart3,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Eye,
  FileCheck2,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  Mail,
  MessageSquareText,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Target,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { motion } from "motion/react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";
import CreateStudentCard from "../components/CreateStudentCard";
import AnimatedCounter from "../components/AnimatedCounter";
import HeroBanner from "../components/HeroBanner";
import DashboardVisualShowcase from "../components/DashboardVisualShowcase";
import SyllabusManagerPanel from "../components/SyllabusManagerPanel";
import MonthlyFeedbackAdminPanel from "../components/MonthlyFeedbackAdminPanel";
import ProfilePhotoCard from "../components/ProfilePhotoCard";
import UserAvatar from "../components/UserAvatar";
import PhotoPreviewModal from "../components/PhotoPreviewModal";
import PaginationControls from "../components/PaginationControls";
import StudentFlipCard from "../components/StudentFlipCard";
import { MotionCard, MotionModal, TiltStatCard } from "../components/MotionPrimitives";
import { buildStudentMetricsMap } from "../utils/studentMetrics";
import heroAdminImg from "../assets/backgrounds/hero-admin.webp";
import { generateMcqCertificate } from "../utils/generateMcqCertificate";

const TABLE_PAGE_SIZE = 10;
const CARD_PAGE_SIZE = 6;

const AdminDashboard = () => {
  const { user, logout } = useAuth();
  const toast = useToast();

  // DASHBOARD DATA
  const [users, setUsers] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [students, setStudents] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [practicals, setPracticals] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [attendanceRecords, setAttendanceRecords] = useState([]);

  // PAGINATION STATES
  const [studentPage, setStudentPage] = useState(1);
  const [studentCardPage, setStudentCardPage] = useState(1);
  const [photoPage, setPhotoPage] = useState(1);
  const [submissionPage, setSubmissionPage] = useState(1);

  // FILTERS & DETAIL MODALS
  const [facultySearch, setFacultySearch] = useState("");
  const [facultyDeptFilter, setFacultyDeptFilter] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [studentDeptFilter, setStudentDeptFilter] = useState("");
  const [selectedUserDetail, setSelectedUserDetail] = useState(null);
  const [selectedDepartmentDetail, setSelectedDepartmentDetail] = useState(null);
  const [photoSearch, setPhotoSearch] = useState("");
  const [photoRoleFilter, setPhotoRoleFilter] = useState("all");
  const [photoDeptFilter, setPhotoDeptFilter] = useState("");
  const [photoPreviewUser, setPhotoPreviewUser] = useState(null);

  // MCQ HISTORY
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [quizHistoryError, setQuizHistoryError] = useState("");

  // MESSAGES AND LOADING
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);

  // CREATE FACULTY FORM
  const [facultyForm, setFacultyForm] = useState({
    name: "",
    email: "",
    password: "",
    department: "",
  });

  // EDIT FACULTY FORM
  const [editingFacultyId, setEditingFacultyId] = useState("");

  const [editFacultyForm, setEditFacultyForm] = useState({
    name: "",
    email: "",
    department: "",
    password: "",
  });

  // EDIT STUDENT FORM
  const [editingStudentId, setEditingStudentId] = useState("");

  const [editStudentForm, setEditStudentForm] = useState({
    name: "",
    email: "",
    enrollmentNumber: "",
    department: "",
    password: "",
  });

  // CREATE SUBJECT FORM
  const [subjectForm, setSubjectForm] = useState({
    name: "",
    subjectCode: "",
    semester: "1",
    department: "MCA",
    facultyId: "",
  });

  // EDIT SUBJECT FORM
  const [editingSubjectId, setEditingSubjectId] = useState("");
  const [editSubjectForm, setEditSubjectForm] = useState({
    name: "",
    subjectCode: "",
    semester: "1",
    department: "MCA",
    facultyId: "",
  });

  // LOAD ADMIN DASHBOARD DATA
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [
        usersRes,
        facultyRes,
        subjectRes,
        practicalRes,
        attendanceRes,
      ] = await Promise.all([
        api.get("/users"),
        api.get("/users?role=faculty"),
        api.get("/subjects"),
        api.get("/practicals"),
        api.get("/attendance").catch(() => ({ data: { records: [] } })),
      ]);

      const allUsers = usersRes.data.users || [];
      const allPracticals =
        practicalRes.data.practicals || [];

      setUsers(allUsers);
      setFaculty(facultyRes.data.users || []);

      setStudents(
        allUsers.filter((item) => item.role === "student")
      );

      setSubjects(subjectRes.data.subjects || []);
      setPracticals(allPracticals);
      setAttendanceRecords(attendanceRes.data?.records || []);

      // LOAD SUBMISSIONS
      const submissionResults = await Promise.all(
        allPracticals.map(async (practical) => {
          try {
            const response = await api.get(
              `/submissions/practical/${practical._id}`
            );

            return (response.data.submissions || []).map(
              (submission) => ({
                ...submission,
                practicalTitle: practical.title,
              })
            );
          } catch {
            return [];
          }
        })
      );

      setSubmissions(submissionResults.flat());

      // LOAD ALL MCQ HISTORY (ADMIN ONLY)
      try {
        setQuizHistoryError("");

        const quizHistoryRes = await api.get(
          "/quizzes/admin/history"
        );

        setQuizAttempts(
          quizHistoryRes.data.attempts || []
        );
      } catch (historyError) {
        setQuizAttempts([]);

        setQuizHistoryError(
          historyError.response?.data?.message ||
          "Unable to load MCQ history"
        );
      }


    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load admin dashboard"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // CREATE FACULTY
  const createFaculty = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.post("/users/faculty", facultyForm);

      setFacultyForm({
        name: "",
        email: "",
        password: "",
        department: "",
      });

      await loadData();

      const okMsg = "Faculty created successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Faculty creation failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // OPEN FACULTY EDIT MODAL
  const startEditFaculty = (item) => {
    setEditingFacultyId(item._id);

    setEditFacultyForm({
      name: item.name || "",
      email: item.email || "",
      department: item.department || "",
      password: "",
    });

    setError("");
    setMessage("");
  };

  // CANCEL FACULTY EDIT
  const cancelEditFaculty = () => {
    setEditingFacultyId("");

    setEditFacultyForm({
      name: "",
      email: "",
      department: "",
      password: "",
    });
  };

  // UPDATE FACULTY
  const updateFaculty = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.patch(
        `/users/faculty/${editingFacultyId}`,
        editFacultyForm
      );

      cancelEditFaculty();

      await loadData();

      const okMsg = "Faculty updated successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Faculty update failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // DELETE FACULTY
  const deleteFaculty = async (item) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${item.name}?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.delete(`/users/faculty/${item._id}`);

      await loadData();

      const okMsg = `${item.name} deleted successfully!`;
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Faculty deletion failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // OPEN STUDENT EDIT MODAL
  const startEditStudent = (student) => {
    setEditingStudentId(student._id);

    setEditStudentForm({
      name: student.name || "",
      email: student.email || "",
      enrollmentNumber:
        student.enrollmentNumber || "",
      department: student.department || "",
      password: "",
    });

    setError("");
    setMessage("");
  };

  // CANCEL STUDENT EDIT
  const cancelEditStudent = () => {
    setEditingStudentId("");

    setEditStudentForm({
      name: "",
      email: "",
      enrollmentNumber: "",
      department: "",
      password: "",
    });
  };

  // UPDATE STUDENT
  const updateStudent = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.patch(
        `/users/students/${editingStudentId}`,
        editStudentForm
      );

      cancelEditStudent();

      await loadData();

      const okMsg = "Student updated successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Student update failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // DELETE STUDENT
  const deleteStudent = async (student) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${student.name}?`
    );

    if (!confirmed) return;

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.delete(
        `/users/students/${student._id}`
      );

      await loadData();

      const okMsg = `${student.name} deleted successfully!`;
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Student deletion failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // CREATE SUBJECT
  const createSubject = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    try {
      setActionLoading(true);

      await api.post("/subjects", {
        ...subjectForm,
        semester: Number(subjectForm.semester),
        facultyId: subjectForm.facultyId || undefined,
      });

      setSubjectForm({
        name: "",
        subjectCode: "",
        semester: "1",
        department: "MCA",
        facultyId: "",
      });

      await loadData();

      const okMsg = "Subject created successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);

    } catch (err) {
      const errMsg = err.response?.data?.message || "Subject creation failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // OPEN SUBJECT EDIT MODAL
  const startEditSubject = (subject) => {
    setEditingSubjectId(subject._id);
    setEditSubjectForm({
      name: subject.name || "",
      subjectCode: subject.subjectCode || "",
      semester: String(subject.semester || 1),
      department: subject.department || "",
      facultyId: subject.facultyId?._id || subject.facultyId || "",
    });
    setError("");
    setMessage("");
  };

  // CANCEL SUBJECT EDIT
  const cancelEditSubject = () => {
    setEditingSubjectId("");
    setEditSubjectForm({
      name: "",
      subjectCode: "",
      semester: "1",
      department: "MCA",
      facultyId: "",
    });
  };

  // UPDATE SUBJECT
  const updateSubject = async (e) => {
    e.preventDefault();
    setError("");
    setMessage("");

    try {
      setActionLoading(true);
      await api.patch(`/subjects/${editingSubjectId}`, {
        ...editSubjectForm,
        semester: Number(editSubjectForm.semester),
        facultyId: editSubjectForm.facultyId || null,
      });
      cancelEditSubject();
      await loadData();
      const okMsg = "Subject updated successfully!";
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Subject update failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // DELETE SUBJECT
  const deleteSubject = async (subject) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${subject.name}? Subjects linked to practicals cannot be deleted.`
    );
    if (!confirmed) return;

    setError("");
    setMessage("");
    try {
      setActionLoading(true);
      await api.delete(`/subjects/${subject._id}`);
      await loadData();
      const okMsg = `${subject.name} deleted successfully!`;
      setMessage(okMsg);
      toast?.success(okMsg);
    } catch (err) {
      const errMsg = err.response?.data?.message || "Subject deletion failed";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setActionLoading(false);
    }
  };

  // FORMAT DATE
  const formatDate = (date) => {
    if (!date) return "N/A";

    return new Date(date).toLocaleDateString();
  };

  // ==========================================
  // MCQ RESULT EXPORT HELPERS (ADMIN)
  // ==========================================
  const getAttemptStatusLabel = (status) => {
    if (status === "auto_submitted") return "Auto Submitted";
    if (status === "in_progress") return "In Progress";
    if (status === "submitted") return "Submitted";
    return status || "Unknown";
  };

  const getAdminResultRows = () =>
    quizAttempts.map((attempt) => ({
      Student: attempt.studentId?.name || "Student Deleted",
      Email: attempt.studentId?.email || "",
      Enrollment: attempt.studentId?.enrollmentNumber || "N/A",
      "Quiz Title": attempt.quizId?.title || "Quiz Deleted",
      Subject: attempt.quizId?.subjectId?.name || "N/A",
      Faculty: attempt.quizId?.facultyId?.name || "N/A",
      Score: attempt.score ?? "",
      "Total Marks": attempt.totalMarks ?? "",
      Percentage:
        attempt.percentage !== null && attempt.percentage !== undefined
          ? `${attempt.percentage}%`
          : "",
      "Start Time": attempt.startedAt
        ? new Date(attempt.startedAt).toLocaleString("en-IN")
        : "N/A",
      "Submit Time": attempt.submittedAt
        ? new Date(attempt.submittedAt).toLocaleString("en-IN")
        : "Not Submitted",
      "Time Taken":
        attempt.timeTakenFormatted || attempt.elapsedFormatted || "—",
      Status: getAttemptStatusLabel(attempt.status),
    }));

  // Download all MCQ attempts as PDF (includes current In Progress rows too).
  const downloadAllResultsPdf = () => {
    if (!quizAttempts.length) {
      window.alert("No MCQ results are available to download.");
      return;
    }

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.text("All MCQ Test Results", 14, 15);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(
      `Generated: ${new Date().toLocaleString("en-IN")} | Total Attempts: ${quizAttempts.length}`,
      14,
      21
    );

    const rows = quizAttempts.map((attempt) => [
      attempt.studentId?.name || "Student Deleted",
      attempt.studentId?.enrollmentNumber || "N/A",
      attempt.quizId?.title || "Quiz Deleted",
      attempt.quizId?.subjectId?.name || "N/A",
      attempt.quizId?.facultyId?.name || "N/A",
      attempt.score ?? "—",
      attempt.totalMarks ?? "—",
      attempt.percentage !== null && attempt.percentage !== undefined
        ? `${attempt.percentage}%`
        : "—",
      attempt.submittedAt
        ? new Date(attempt.submittedAt).toLocaleString("en-IN")
        : "Not Submitted",
      attempt.timeTakenFormatted || attempt.elapsedFormatted || "—",
      getAttemptStatusLabel(attempt.status),
    ]);

    autoTable(doc, {
      startY: 26,
      head: [[
        "Student",
        "Enrollment",
        "Quiz",
        "Subject",
        "Faculty",
        "Score",
        "Total",
        "%",
        "Submitted At",
        "Time Taken",
        "Status",
      ]],
      body: rows,
      theme: "grid",
      styles: { fontSize: 7, cellPadding: 2, overflow: "linebreak" },
      headStyles: { fillColor: [23, 43, 77], textColor: 255 },
      margin: { left: 10, right: 10 },
    });

    doc.save("Admin_All_MCQ_Results.pdf");
  };

  // Download all MCQ attempts as Excel workbook.
  
    const downloadAllResultsExcel = async () => {
  if (!quizAttempts.length) {
    window.alert("No MCQ results are available to download.");
    return;
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("All MCQ Results");

  const rows = getAdminResultRows();
  const headers = Object.keys(rows[0] || {});

  worksheet.columns = headers.map((header) => ({
    header,
    key: header,
    width: 20,
  }));

  worksheet.addRows(rows);

  worksheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
  worksheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FF172B4D" },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "Admin_All_MCQ_Results.xlsx";
  link.click();
  URL.revokeObjectURL(url);
};
  // Generate one QR-enabled certificate for a submitted attempt.
  const downloadStudentCertificate = async (attempt) => {
    const normalizedStatus = String(attempt.status || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    if (
      !["submitted", "auto_submitted"].includes(normalizedStatus) ||
      !attempt.submittedAt
    ) {
      window.alert(
        "Certificate is available only after the test has been submitted."
      );
      return;
    }

    await generateMcqCertificate({
      ...attempt,
      attemptId: attempt._id,
      studentName: attempt.studentId?.name || "Student",
      enrollmentNo: attempt.studentId?.enrollmentNumber || "N/A",
      quizTitle: attempt.quizId?.title || "MCQ Assessment",
      status: normalizedStatus,
      submittedAt: attempt.submittedAt,
    });
  };

  // ==========================================
  // ADVANCED ANALYTICS (DERIVED FROM LOADED DATA)
  // Completed score metrics exclude In Progress attempts.
  // The project currently treats 50% as the pass threshold.
  // ==========================================
  const completedQuizAttempts = quizAttempts.filter((attempt) =>
    ["submitted", "auto_submitted"].includes(attempt.status)
  );

  const submittedQuizCount = quizAttempts.filter(
    (attempt) => attempt.status === "submitted"
  ).length;

  const autoSubmittedQuizCount = quizAttempts.filter(
    (attempt) => attempt.status === "auto_submitted"
  ).length;

  const inProgressQuizCount = quizAttempts.filter(
    (attempt) => attempt.status === "in_progress"
  ).length;

  const getAnalyticsPercentage = (attempt) => {
    if (attempt.percentage !== null && attempt.percentage !== undefined) {
      const percentage = Number(attempt.percentage);
      return Number.isFinite(percentage) ? percentage : null;
    }

    const score = Number(attempt.score);
    const total = Number(attempt.totalMarks);

    return Number.isFinite(score) && Number.isFinite(total) && total > 0
      ? (score / total) * 100
      : null;
  };

  const completedPercentages = completedQuizAttempts
    .map(getAnalyticsPercentage)
    .filter((value) => value !== null);

  const averageQuizPercentage = completedPercentages.length
    ? completedPercentages.reduce((sum, value) => sum + value, 0) /
      completedPercentages.length
    : 0;

  const passedQuizCount = completedPercentages.filter(
    (percentage) => percentage >= 50
  ).length;

  const passRate = completedPercentages.length
    ? (passedQuizCount / completedPercentages.length) * 100
    : 0;

  const completionRate = quizAttempts.length
    ? (completedQuizAttempts.length / quizAttempts.length) * 100
    : 0;

  const completedSubmissionsCount = submissions.filter(
    (item) => String(item.status || "").toLowerCase() === "reviewed"
  ).length;
  const pendingSubmissionsCount = Math.max(
    0,
    submissions.length - completedSubmissionsCount
  );

  const recentUsers = [...users]
    .sort(
      (a, b) =>
        new Date(b.createdAt || 0).getTime() -
        new Date(a.createdAt || 0).getTime()
    )
    .slice(0, 5);

  const recentActivities = [
    ...submissions.map((sub) => ({
      id: `sub-${sub._id}`,
      title: `${sub.studentId?.name || "Student"} submitted ${sub.practicalTitle || sub.practicalId?.title || "Practical"}`,
      detail: `Status: ${sub.status || "submitted"}`,
      dotClass:
        String(sub.status).toLowerCase() === "reviewed"
          ? "is-teal"
          : "is-amber",
      date: sub.submittedAt || sub.createdAt,
    })),
    ...completedQuizAttempts.map((attempt) => ({
      id: `quiz-${attempt._id}`,
      title: `${attempt.studentId?.name || "Student"} completed ${attempt.quizId?.title || "MCQ Test"}`,
      detail: `Score: ${attempt.score ?? 0}/${attempt.totalMarks ?? 0}`,
      dotClass: "is-indigo",
      date: attempt.submittedAt || attempt.createdAt,
    })),
    ...practicals.map((item) => ({
      id: `prac-${item._id}`,
      title: `Practical assigned: ${item.title}`,
      detail: `${item.subjectId?.name || "Subject"} · By ${item.facultyId?.name || "Faculty"}`,
      dotClass: "",
      date: item.createdAt,
    })),
  ]
    .sort((a, b) => new Date(b.date || 0).getTime() - new Date(a.date || 0).getTime())
    .slice(0, 6);

  const analyticsNow = new Date();
  const monthlyQuizStats = Array.from({ length: 6 }, (_, index) => {
    const monthDate = new Date(
      analyticsNow.getFullYear(),
      analyticsNow.getMonth() - 5 + index,
      1
    );

    const count = completedQuizAttempts.filter((attempt) => {
      if (!attempt.submittedAt) return false;
      const submittedDate = new Date(attempt.submittedAt);
      return (
        !Number.isNaN(submittedDate.getTime()) &&
        submittedDate.getFullYear() === monthDate.getFullYear() &&
        submittedDate.getMonth() === monthDate.getMonth()
      );
    }).length;

    return {
      label: monthDate.toLocaleDateString("en-IN", { month: "short" }),
      count,
    };
  });

  const maxMonthlyQuizCount = Math.max(
    1,
    ...monthlyQuizStats.map((item) => item.count)
  );

  const subjectAnalyticsMap = completedQuizAttempts.reduce((map, attempt) => {
    const subjectName = attempt.quizId?.subjectId?.name || "Unknown Subject";
    const percentage = getAnalyticsPercentage(attempt);

    if (percentage === null) return map;

    if (!map[subjectName]) {
      map[subjectName] = { subject: subjectName, total: 0, count: 0 };
    }

    map[subjectName].total += percentage;
    map[subjectName].count += 1;
    return map;
  }, {});

  const subjectAnalytics = Object.values(subjectAnalyticsMap)
    .map((item) => ({
      ...item,
      average: item.count ? item.total / item.count : 0,
    }))
    .sort((a, b) => b.average - a.average);

  const quizAnalyticsMap = completedQuizAttempts.reduce((map, attempt) => {
    const quizName = attempt.quizId?.title || "Deleted Quiz";
    const percentage = getAnalyticsPercentage(attempt);

    if (percentage === null) return map;

    if (!map[quizName]) {
      map[quizName] = { quiz: quizName, total: 0, count: 0 };
    }

    map[quizName].total += percentage;
    map[quizName].count += 1;
    return map;
  }, {});

  const topQuizAnalytics = Object.values(quizAnalyticsMap)
    .map((item) => ({
      ...item,
      average: item.count ? item.total / item.count : 0,
    }))
    .sort((a, b) => b.average - a.average)
    .slice(0, 5);

  const downloadAnalyticsReport = () => {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("Admin Analytics Report", 14, 18);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, 14, 25);

    autoTable(doc, {
      startY: 32,
      head: [["Metric", "Value"]],
      body: [
        ["Total Users", String(users.length)],
        ["Total Students", String(students.length)],
        ["Total Faculty", String(faculty.length)],
        ["Total Subjects", String(subjects.length)],
        ["Total Practicals", String(practicals.length)],
        ["Practical Submissions", String(submissions.length)],
        ["Total MCQ Attempts", String(quizAttempts.length)],
        ["Student-submitted Tests", String(submittedQuizCount)],
        ["Auto-submitted Tests", String(autoSubmittedQuizCount)],
        ["In-progress Tests", String(inProgressQuizCount)],
        ["Average Completed MCQ Score", `${averageQuizPercentage.toFixed(2)}%`],
        ["Pass Rate (50% threshold)", `${passRate.toFixed(2)}%`],
        ["MCQ Completion Rate", `${completionRate.toFixed(2)}%`],
      ],
      theme: "grid",
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [23, 43, 77], textColor: 255 },
    });

    let nextY = (doc.lastAutoTable?.finalY || 120) + 10;

    if (subjectAnalytics.length) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Subject-wise Average Performance", 14, nextY);
      autoTable(doc, {
        startY: nextY + 4,
        head: [["Subject", "Completed Attempts", "Average Score"]],
        body: subjectAnalytics.map((item) => [
          item.subject,
          String(item.count),
          `${item.average.toFixed(2)}%`,
        ]),
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [23, 43, 77], textColor: 255 },
      });
      nextY = (doc.lastAutoTable?.finalY || nextY + 25) + 10;
    }

    if (monthlyQuizStats.length) {
      if (nextY > 250) {
        doc.addPage();
        nextY = 20;
      }
      doc.setFont("helvetica", "bold");
      doc.setFontSize(12);
      doc.text("Monthly Completed MCQ Attempts (Last 6 Months)", 14, nextY);
      autoTable(doc, {
        startY: nextY + 4,
        head: [["Month", "Completed Attempts"]],
        body: monthlyQuizStats.map((item) => [item.label, String(item.count)]),
        theme: "grid",
        styles: { fontSize: 8, cellPadding: 2 },
        headStyles: { fillColor: [23, 43, 77], textColor: 255 },
      });
    }

    doc.save("Admin_Analytics_Report.pdf");
  };

  // DEPARTMENT SUMMARY CARDS & FILTERED FACULTY / STUDENTS
  const departmentMap = new Map();
  const ensureDept = (rawName) => {
    const clean = String(rawName || "").trim();
    if (!clean) return null;
    const key = clean.toLowerCase();
    if (!departmentMap.has(key)) {
      departmentMap.set(key, {
        name: clean,
        facultyMembers: [],
        studentMembers: [],
        subjects: [],
      });
    }
    return departmentMap.get(key);
  };

  faculty.forEach((f) => ensureDept(f.department)?.facultyMembers.push(f));
  students.forEach((s) => ensureDept(s.department)?.studentMembers.push(s));
  subjects.forEach((sub) => ensureDept(sub.department)?.subjects.push(sub));

  const departmentsList = Array.from(departmentMap.values())
    .map((dept) => {
      const deptSubjectIds = new Set(dept.subjects.map((sub) => String(sub._id)));
      const deptPracticalsCount = practicals.filter((p) =>
        deptSubjectIds.has(String(p.subjectId?._id || p.subjectId))
      ).length;
      return {
        ...dept,
        practicalsCount: deptPracticalsCount,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  const departmentFilterNames = departmentsList.map((d) => d.name);

  const filteredFaculty = faculty.filter((item) => {
    const query = facultySearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      String(item.name || "").toLowerCase().includes(query) ||
      String(item.email || "").toLowerCase().includes(query) ||
      String(item.department || "").toLowerCase().includes(query);
    const matchesDept =
      !facultyDeptFilter ||
      String(item.department || "").trim().toLowerCase() ===
        facultyDeptFilter.toLowerCase();
    return matchesSearch && matchesDept;
  });

  const filteredStudents = students.filter((item) => {
    const query = studentSearch.trim().toLowerCase();
    const matchesSearch =
      !query ||
      String(item.name || "").toLowerCase().includes(query) ||
      String(item.email || "").toLowerCase().includes(query) ||
      String(item.enrollmentNumber || "").toLowerCase().includes(query) ||
      String(item.department || "").toLowerCase().includes(query);
    const matchesDept =
      !studentDeptFilter ||
      String(item.department || "").trim().toLowerCase() ===
        studentDeptFilter.toLowerCase();
    return matchesSearch && matchesDept;
  });

  // Protected admin accounts are intentionally excluded from user photo bulk management.
  const photoManageableUsers = [...students, ...faculty].filter(
    (item) => String(item.role || "").toLowerCase() !== "admin"
  );

  const filteredPhotoUsers = photoManageableUsers.filter((item) => {
    const roleMatches =
      photoRoleFilter === "all" ||
      String(item.role || "").toLowerCase() === photoRoleFilter;
    const deptMatches =
      !photoDeptFilter ||
      String(item.department || "").trim().toLowerCase() ===
        photoDeptFilter.toLowerCase();
    const query = photoSearch.trim().toLowerCase();
    const searchMatches =
      !query ||
      String(item.name || "").toLowerCase().includes(query) ||
      String(item.email || "").toLowerCase().includes(query) ||
      String(item.enrollmentNumber || "").toLowerCase().includes(query) ||
      String(item.department || "").toLowerCase().includes(query);
    return roleMatches && deptMatches && searchMatches;
  });

  useEffect(() => {
    setStudentPage(1);
    setStudentCardPage(1);
  }, [studentSearch, studentDeptFilter, students.length]);

  useEffect(() => {
    setPhotoPage(1);
  }, [photoSearch, photoRoleFilter, photoDeptFilter, users.length]);

  useEffect(() => {
    setSubmissionPage(1);
  }, [submissions.length]);

  const studentMetricsMap = useMemo(
    () =>
      buildStudentMetricsMap({
        submissions,
        quizAttempts,
        attendanceRecords,
      }),
    [submissions, quizAttempts, attendanceRecords]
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

  const totalStudentCardPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / CARD_PAGE_SIZE)
  );
  const safeStudentCardPage = Math.min(studentCardPage, totalStudentCardPages);
  const paginatedStudentCards = filteredStudents.slice(
    (safeStudentCardPage - 1) * CARD_PAGE_SIZE,
    safeStudentCardPage * CARD_PAGE_SIZE
  );

  const totalPhotoPages = Math.max(
    1,
    Math.ceil(filteredPhotoUsers.length / CARD_PAGE_SIZE)
  );
  const safePhotoPage = Math.min(photoPage, totalPhotoPages);
  const paginatedPhotoUsers = filteredPhotoUsers.slice(
    (safePhotoPage - 1) * CARD_PAGE_SIZE,
    safePhotoPage * CARD_PAGE_SIZE
  );

  const totalSubmissionPages = Math.max(
    1,
    Math.ceil(submissions.length / TABLE_PAGE_SIZE)
  );
  const safeSubmissionPage = Math.min(submissionPage, totalSubmissionPages);
  const paginatedSubmissions = submissions.slice(
    (safeSubmissionPage - 1) * TABLE_PAGE_SIZE,
    safeSubmissionPage * TABLE_PAGE_SIZE
  );

  return (
    <div className="dashboard-page">

      {/* HEADER */}
      <DashboardHeader
        role="admin"
        title="Student Lab Management"
        subtitle="Admin Dashboard"
        user={user}
        onLogout={logout}
      />

      <main id="dashboard-overview" className="dashboard-content">
        <HeroBanner
          image={heroAdminImg}
          badge="University Admin Control Center"
          title="Admin Dashboard"
          subtitle="Manage faculty, students, subjects, practical assignments, MCQ examinations, certificates, and live academic analytics."
          actions={
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <a href="#submission-overview" className="hero-primary-btn" style={{ textDecoration: "none" }}>
                Submission Overview
              </a>
              <a href="#mcq-results" className="hero-ghost-btn" style={{ textDecoration: "none" }}>
                MCQ Results
              </a>
            </div>
          }
          metrics={[
            { label: "Total Users", value: users.length },
            { label: "Subjects", value: subjects.length },
            { label: "Practicals", value: practicals.length },
          ]}
        />

        {/* ERROR MESSAGE */}
        {error && (
          <div className="dashboard-error">
            {error}
          </div>
        )}

        {/* SUCCESS MESSAGE */}
        {message && (
          <div className="dashboard-success">
            {message}
          </div>
        )}

        {/* DASHBOARD STATISTICS */}
        <div className="dashboard-stats">
          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Total Students</p>
              <span className="stat-icon-badge" aria-hidden="true">
                <GraduationCap size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={students.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Total Faculty</p>
              <span className="stat-icon-badge is-teal" aria-hidden="true">
                <Users size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={faculty.length} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Total Subjects</p>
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
              <p>Pending Submissions</p>
              <span className="stat-icon-badge is-amber" aria-hidden="true">
                <Clock3 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={pendingSubmissionsCount} /></h3>
          </TiltStatCard>

          <TiltStatCard className="dashboard-card">
            <div className="stat-card-header">
              <p>Completed Submissions</p>
              <span className="stat-icon-badge is-green" aria-hidden="true">
                <CheckCircle2 size={18} />
              </span>
            </div>
            <h3><AnimatedCounter value={completedSubmissionsCount} /></h3>
          </TiltStatCard>
        </div>

        {/* QUICK ACTIONS & MANAGEMENT SHORTCUTS */}
        <MotionCard className="dashboard-card" aria-label="Quick Actions and Management Shortcuts">
          <div className="section-title-row">
            <h2>
              <Target size={20} className="section-title-icon" aria-hidden="true" />
              <span>Quick Actions &amp; Management Shortcuts</span>
            </h2>
            <button
              type="button"
              className="view-button"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw size={15} className={loading ? "working-icon-animation" : ""} aria-hidden="true" />
              <span>{loading ? "Refreshing..." : "Refresh All Data"}</span>
            </button>
          </div>
          <div className="quick-shortcuts-grid">
            <a href="#create-users-section" className="shortcut-pill-btn">
              <UserPlus size={15} aria-hidden="true" />
              <span>Add Student / Faculty</span>
            </a>
            <a href="#create-subject-section" className="shortcut-pill-btn">
              <Plus size={15} aria-hidden="true" />
              <span>Add Subject</span>
            </a>
            <a href="#faculty-management" className="shortcut-pill-btn">
              <Users size={15} aria-hidden="true" />
              <span>Faculty ({faculty.length})</span>
            </a>
            <a href="#student-management" className="shortcut-pill-btn">
              <GraduationCap size={15} aria-hidden="true" />
              <span>Students ({students.length})</span>
            </a>
            <a href="#subject-management" className="shortcut-pill-btn">
              <BookOpen size={15} aria-hidden="true" />
              <span>Subjects ({subjects.length})</span>
            </a>
            <a href="#practical-assignments" className="shortcut-pill-btn">
              <ClipboardList size={15} aria-hidden="true" />
              <span>Practicals ({practicals.length})</span>
            </a>
            <a href="#submission-overview" className="shortcut-pill-btn">
              <FileCheck2 size={15} aria-hidden="true" />
              <span>Submissions ({submissions.length})</span>
            </a>
            <a href="#mcq-results" className="shortcut-pill-btn">
              <Award size={15} aria-hidden="true" />
              <span>MCQ History ({quizAttempts.length})</span>
            </a>
            <a href="#department-overview" className="shortcut-pill-btn">
              <Building2 size={15} aria-hidden="true" />
              <span>Departments ({departmentsList.length})</span>
            </a>
            <a href="#my-profile-photo" className="shortcut-pill-btn">
              <Camera size={15} aria-hidden="true" />
              <span>Admin Photo</span>
            </a>
            <a href="#photo-management" className="shortcut-pill-btn">
              <Users size={15} aria-hidden="true" />
              <span>Photo Manager ({photoManageableUsers.length})</span>
            </a>
            <a href="#syllabus-management" className="shortcut-pill-btn">
              <BookOpen size={15} aria-hidden="true" />
              <span>Syllabus &amp; Reading</span>
            </a>
            <a href="#reading-analytics" className="shortcut-pill-btn">
              <BarChart3 size={15} aria-hidden="true" />
              <span>Reading Analytics</span>
            </a>
            <a href="#monthly-feedback" className="shortcut-pill-btn">
              <MessageSquareText size={15} aria-hidden="true" />
              <span>Monthly Feedback</span>
            </a>
          </div>
        </MotionCard>

        {/* ADMIN PROFILE PHOTO */}
        <MotionCard id="my-profile-photo" className="dashboard-card">
          <ProfilePhotoCard
            title="Admin Profile Photo"
            subtitle="Upload, preview, change, or delete your administrator profile photo displayed in the header and profile."
          />
        </MotionCard>

        {/* THREE EDUCATIONAL CAMPUS VISUAL CARDS */}
        <DashboardVisualShowcase />

        {/* DEPARTMENT INFORMATION CARDS */}
        <MotionCard id="department-overview" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Building2 size={20} className="section-title-icon" aria-hidden="true" />
                <span>Department Information ({departmentsList.length})</span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                Click any department card to view its faculty members, enrolled students, and subjects.
              </small>
            </div>
          </div>

          {departmentsList.length === 0 ? (
            <p className="empty-state">
              No departments assigned yet. Create faculty, students, or subjects with department names.
            </p>
          ) : (
            <div className="department-cards-grid">
              {departmentsList.map((dept) => (
                <button
                  key={dept.name}
                  type="button"
                  className="department-card"
                  onClick={() => setSelectedDepartmentDetail(dept)}
                >
                  <div className="department-card-head">
                    <strong style={{ fontSize: 16 }}>{dept.name}</strong>
                    <Eye size={16} aria-hidden="true" />
                  </div>
                  <div className="department-card-stats">
                    <span>{dept.facultyMembers.length} Faculty</span>
                    <span>{dept.studentMembers.length} Students</span>
                    <span>{dept.subjects.length} Subjects</span>
                    <span>{dept.practicalsCount} Practicals</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </MotionCard>

        {/* LIVE SYSTEM ACTIVITY & RECENT USERS */}
        <MotionCard className="highlights-grid" aria-label="Recent Platform Activity and Users">
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Recent Platform Activities</h3>
            {recentActivities.length === 0 ? (
              <p className="empty-state">No practical, submission, or MCQ activities recorded yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {recentActivities.map((act) => (
                  <div key={act.id} className="activity-timeline-item">
                    <span className={`activity-dot ${act.dotClass}`.trim()} />
                    <div className="activity-body">
                      <strong>{act.title}</strong>
                      <small>
                        {act.detail}
                        {act.date ? ` · ${new Date(act.date).toLocaleDateString()}` : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Recent Registered Users</h3>
            {recentUsers.length === 0 ? (
              <p className="empty-state">No user accounts loaded yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {recentUsers.map((entry) => (
                  <div key={entry._id} className="activity-timeline-item">
                    <span
                      className={`activity-dot ${
                        entry.role === "faculty"
                          ? "is-teal"
                          : entry.role === "admin"
                            ? "is-indigo"
                            : ""
                      }`.trim()}
                    />
                    <div className="activity-body">
                      <strong>
                        {entry.name} · <span style={{ textTransform: "uppercase", fontSize: 11 }}>{entry.role}</span>
                      </strong>
                      <small>
                        {entry.email}
                        {entry.department ? ` · ${entry.department}` : ""}
                        {entry.createdAt ? ` · Joined ${new Date(entry.createdAt).toLocaleDateString()}` : ""}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </MotionCard>

        {/* ==========================================
            ADVANCED ANALYTICS DASHBOARD
        ========================================== */}
        <MotionCard id="analytics-overview" className="dashboard-card" style={{ marginTop: 20 }}>
          <div className="section-title-row" style={{ gap: 12, flexWrap: "wrap" }}>
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 9 }}>
                <BarChart3 size={22} /> Advanced Analytics Overview
              </h2>
              <small style={{ color: "var(--text-secondary, #64748b)" }}>
                Live insights from the records currently loaded in Admin Dashboard.
              </small>
            </div>

            <button
              type="button"
              className="view-button"
              onClick={downloadAnalyticsReport}
            >
              <FileText size={16} /> Download Analytics PDF
            </button>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 175px), 1fr))",
              gap: 14,
              marginTop: 18,
            }}
          >
            <div className="dashboard-card" style={{ margin: 0, borderTop: "3px solid #2563eb" }}>
              <GraduationCap size={23} color="#2563eb" />
              <h3><AnimatedCounter value={students.length} /></h3>
              <p>Total Students</p>
            </div>
            <div className="dashboard-card" style={{ margin: 0, borderTop: "3px solid #0d9488" }}>
              <Activity size={23} color="#0d9488" />
              <h3><AnimatedCounter value={completedQuizAttempts.length} /></h3>
              <p>Completed MCQ Attempts</p>
            </div>
            <div className="dashboard-card" style={{ margin: 0, borderTop: "3px solid #d97706" }}>
              <TrendingUp size={23} color="#d97706" />
              <h3><AnimatedCounter value={averageQuizPercentage} decimals={1} suffix="%" /></h3>
              <p>Average Completed Score</p>
            </div>
            <div className="dashboard-card" style={{ margin: 0, borderTop: "3px solid #16a34a" }}>
              <Target size={23} color="#16a34a" />
              <h3><AnimatedCounter value={passRate} decimals={1} suffix="%" /></h3>
              <p>Pass Rate (50%+)</p>
            </div>
            <div className="dashboard-card" style={{ margin: 0, borderTop: "3px solid #7c3aed" }}>
              <BarChart3 size={23} color="#7c3aed" />
              <h3><AnimatedCounter value={completionRate} decimals={1} suffix="%" /></h3>
              <p>Attempt Completion Rate</p>
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))",
              gap: 16,
              marginTop: 18,
            }}
          >
            {/* MONTHLY MCQ ACTIVITY */}
            <div className="dashboard-card" style={{ margin: 0 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Activity size={19} /> Monthly Completed MCQ Attempts
              </h3>
              <p style={{ color: "var(--text-secondary, #64748b)", fontSize: 12 }}>
                Last six calendar months, based on submittedAt date.
              </p>

              {completedQuizAttempts.length === 0 ? (
                <p className="empty-state">No completed MCQ attempts available for the chart.</p>
              ) : (
                <div
                  style={{
                    display: "flex",
                    alignItems: "end",
                    gap: 10,
                    minHeight: 190,
                    padding: "16px 4px 4px",
                  }}
                >
                  {monthlyQuizStats.map((item) => (
                    <div
                      key={item.label + item.count}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        display: "flex",
                        flexDirection: "column",
                        alignItems: "center",
                        justifyContent: "end",
                        gap: 7,
                        height: 170,
                      }}
                    >
                      <strong style={{ fontSize: 12 }}>
                        <AnimatedCounter value={item.count} duration={0.65} />
                      </strong>
                      <motion.div
                        title={`${item.label}: ${item.count} completed attempts`}
                        initial={{ scaleY: 0 }}
                        whileInView={{ scaleY: 1 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
                        style={{
                          width: "min(100%, 34px)",
                          height: `${Math.max(5, (item.count / maxMonthlyQuizCount) * 125)}px`,
                          background: "linear-gradient(180deg, #60a5fa, #4f46e5)",
                          borderRadius: "7px 7px 2px 2px",
                          transformOrigin: "bottom center",
                        }}
                      />
                      <small style={{ color: "var(--text-secondary, #64748b)" }}>{item.label}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* SUBJECT PERFORMANCE */}
            <div className="dashboard-card" style={{ margin: 0 }}>
              <h3 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <GraduationCap size={19} /> Subject-wise Average Score
              </h3>
              <p style={{ color: "var(--text-secondary, #64748b)", fontSize: 12 }}>
                Average percentage across completed attempts with a score.
              </p>

              {subjectAnalytics.length === 0 ? (
                <p className="empty-state">No subject score data available yet.</p>
              ) : (
                <div style={{ display: "grid", gap: 15, marginTop: 18 }}>
                  {subjectAnalytics.slice(0, 7).map((item) => (
                    <div key={item.subject}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: 10, marginBottom: 6 }}>
                        <strong style={{ fontSize: 13 }}>{item.subject}</strong>
                        <strong style={{ fontSize: 13 }}>
                          <AnimatedCounter value={item.average} decimals={1} suffix="%" duration={0.7} />
                        </strong>
                      </div>
                      <div style={{ height: 9, background: "var(--color-border)", borderRadius: 99, overflow: "hidden" }}>
                        <motion.div
                          initial={{ scaleX: 0 }}
                          whileInView={{ scaleX: 1 }}
                          viewport={{ once: true }}
                          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                          style={{
                            width: `${Math.max(0, Math.min(100, item.average))}%`,
                            height: "100%",
                            background: "linear-gradient(90deg, #14b8a6, #0f766e)",
                            borderRadius: 99,
                            transformOrigin: "left center",
                          }}
                        />
                      </div>
                      <small style={{ color: "var(--text-secondary, #64748b)" }}>
                        {item.count} completed {item.count === 1 ? "attempt" : "attempts"}
                      </small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* STATUS SUMMARY + QUIZ RANKING */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 250px), 1fr))",
              gap: 16,
              marginTop: 16,
            }}
          >
            <div className="dashboard-card" style={{ margin: 0 }}>
              <h3>MCQ Attempt Status</h3>
              {[
                { label: "Student Submitted", value: submittedQuizCount, color: "#16a34a" },
                { label: "Auto Submitted", value: autoSubmittedQuizCount, color: "#2563eb" },
                { label: "In Progress", value: inProgressQuizCount, color: "#d97706" },
              ].map((item) => (
                <div key={item.label} style={{ marginTop: 15 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginBottom: 5 }}>
                    <span>{item.label}</span>
                    <strong><AnimatedCounter value={item.value} duration={0.65} /></strong>
                  </div>
                  <div style={{ height: 9, background: "var(--color-border)", borderRadius: 99, overflow: "hidden" }}>
                    <motion.div
                      initial={{ scaleX: 0 }}
                      whileInView={{ scaleX: 1 }}
                      viewport={{ once: true }}
                      transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
                      style={{
                        width: `${quizAttempts.length ? (item.value / quizAttempts.length) * 100 : 0}%`,
                        height: "100%",
                        background: item.color,
                        borderRadius: 99,
                        transformOrigin: "left center",
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div className="dashboard-card" style={{ margin: 0 }}>
              <h3>Top Quiz Performance</h3>
              <p style={{ color: "var(--text-secondary, #64748b)", fontSize: 12 }}>
                Ranked by average percentage; completed attempts only.
              </p>
              {topQuizAnalytics.length === 0 ? (
                <p className="empty-state">No completed quiz scores available yet.</p>
              ) : (
                <div style={{ display: "grid", gap: 12, marginTop: 14 }}>
                  {topQuizAnalytics.map((item, index) => (
                    <div key={item.quiz} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, borderBottom: "1px solid var(--border-color, #e2e8f0)", paddingBottom: 9 }}>
                      <div style={{ display: "flex", gap: 10, minWidth: 0 }}>
                        <strong style={{ color: "#64748b" }}>#{index + 1}</strong>
                        <div style={{ minWidth: 0 }}>
                          <strong style={{ display: "block", overflowWrap: "anywhere" }}>{item.quiz}</strong>
                          <small style={{ color: "var(--text-secondary, #64748b)" }}>
                            {item.count} completed {item.count === 1 ? "attempt" : "attempts"}
                          </small>
                        </div>
                      </div>
                      <strong style={{ color: "#0f766e", whiteSpace: "nowrap" }}>{item.average.toFixed(1)}%</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <p style={{ marginTop: 14, fontSize: 12, color: "var(--text-secondary, #64748b)" }}>
            Analytics are calculated from the users, practicals, submissions and MCQ history already loaded for this Admin account. Pass rate uses the 50% threshold used by the Student test result screen. No sample data is added.
          </p>
        </MotionCard>


        {/* ==========================================
    ADMIN: ALL MCQ TEST HISTORY
========================================== */}
        <MotionCard id="mcq-results" className="dashboard-card">

          <div className="section-title-row">
            <h2>All MCQ Test History</h2>

            <button
              type="button"
              className="view-button"
              onClick={loadData}
              disabled={loading}
            >
              Refresh MCQ History
            </button>
          </div>

          <div className="dashboard-stats">

            <div className="dashboard-card">
              <h3>{quizAttempts.length}</h3>
              <p>Total Attempts</p>
            </div>

            <div className="dashboard-card">
              <h3>
                {quizAttempts.filter(
                  (item) => item.status === "submitted"
                ).length}
              </h3>
              <p>Submitted</p>
            </div>

            <div className="dashboard-card">
              <h3>
                {quizAttempts.filter(
                  (item) => item.status === "auto_submitted"
                ).length}
              </h3>
              <p>Auto Submitted</p>
            </div>

            <div className="dashboard-card">
              <h3>
                {quizAttempts.filter(
                  (item) => item.status === "in_progress"
                ).length}
              </h3>
              <p>In Progress</p>
            </div>

          </div>

          {quizAttempts.length > 0 && (
            <div className="section-title-row">
              <div>
                <strong>Download All MCQ Results</strong>
                <br />
                <small>
                  Export includes all attempts currently loaded, including In Progress attempts.
                </small>
              </div>

              <div className="practical-actions">
                <button
                  type="button"
                  className="view-button"
                  onClick={downloadAllResultsPdf}
                >
                  <FileText size={16} />
                  <span>Results PDF</span>
                </button>

                <button
                  type="button"
                  className="view-button"
                  onClick={downloadAllResultsExcel}
                >
                  <FileSpreadsheet size={16} />
                  <span>Results Excel</span>
                </button>
              </div>
            </div>
          )}

          {quizHistoryError && (
            <div className="dashboard-error">
              {quizHistoryError}
            </div>
          )}

          {!quizHistoryError && quizAttempts.length === 0 && (
            <p className="empty-state">
              No MCQ attempts available yet.
            </p>
          )}

          {quizAttempts.length > 0 && (
            <div className="table-scroll table-scroll-wide">

              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: "160px" }}>Student Name</th>
                    <th style={{ minWidth: "120px" }}>Enrollment No.</th>
                    <th className="mcq-quiz-title-th" style={{ minWidth: "180px" }}>Quiz Title</th>
                    <th style={{ minWidth: "150px" }}>Subject</th>
                    <th style={{ minWidth: "130px" }}>Faculty</th>
                    <th style={{ minWidth: "70px" }}>Score</th>
                    <th style={{ minWidth: "90px" }}>Total Marks</th>
                    <th style={{ minWidth: "95px" }}>Percentage</th>
                    <th style={{ minWidth: "155px" }}>Start Time</th>
                    <th style={{ minWidth: "155px" }}>Submit Time</th>
                    <th style={{ minWidth: "95px" }}>Time Taken</th>
                    <th style={{ minWidth: "110px" }}>Status</th>
                    <th style={{ minWidth: "130px" }}>Certificate</th>
                  </tr>
                </thead>

                <tbody>
                  {quizAttempts.map((attempt) => (
                    <tr key={attempt._id}>

                      <td>
                        <strong>
                          {attempt.studentId?.name || "Student Deleted"}
                        </strong>
                        <br />
                        <small>
                          {attempt.studentId?.email || ""}
                        </small>
                      </td>

                      <td>
                        {attempt.studentId?.enrollmentNumber || "N/A"}
                      </td>

                      <td className="mcq-quiz-title" style={{ minWidth: "180px", wordBreak: "keep-all" }}>
                        {attempt.quizId?.title || "Quiz Deleted"}
                      </td>

                      <td>
                        {attempt.quizId?.subjectId?.name || "N/A"}
                      </td>

                      <td>
                        {attempt.quizId?.facultyId?.name || "N/A"}
                      </td>

                      <td>{attempt.score ?? "—"}</td>

                      <td>{attempt.totalMarks ?? "—"}</td>

                      <td>
                        {attempt.percentage !== null &&
                          attempt.percentage !== undefined
                          ? `${attempt.percentage}%`
                          : "—"}
                      </td>

                      <td>
                        {attempt.startedAt
                          ? new Date(attempt.startedAt).toLocaleString("en-IN")
                          : "N/A"}
                      </td>

                      <td>
                        {attempt.submittedAt
                          ? new Date(attempt.submittedAt).toLocaleString("en-IN")
                          : "Not Submitted"}
                      </td>

                      <td>
                        {attempt.timeTakenFormatted ||
                          attempt.elapsedFormatted ||
                          "—"}
                      </td>

                      <td>
                        <span
                          className={`status-badge ${attempt.status === "submitted" || attempt.status === "auto_submitted"
                              ? "reviewed"
                              : "pending"
                            }`}
                        >
                          {getAttemptStatusLabel(attempt.status)}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="certificate-btn"
                          onClick={() => downloadStudentCertificate(attempt)}
                          disabled={
                            !["submitted", "auto_submitted"].includes(attempt.status) ||
                            !attempt.submittedAt
                          }
                          title={
                            ["submitted", "auto_submitted"].includes(attempt.status)
                              ? "Download student certificate"
                              : "Certificate is available after submission"
                          }
                        >
                          <Award size={15} />
                          <span>Certificate</span>
                        </button>
                      </td>

                    </tr>
                  ))}
                </tbody>
              </table>

            </div>
          )}

        </MotionCard>



        {/* REFRESH DASHBOARD */}
        <MotionCard className="dashboard-card">

          <button
            type="button"
            onClick={loadData}
            disabled={loading}
          >
            <RefreshCw size={15} className={loading ? "working-icon-animation" : ""} aria-hidden="true" />
            <span>{loading ? "Refreshing..." : "Refresh Dashboard"}</span>
          </button>

        </MotionCard>

        {/* CREATE USERS (STUDENT & FACULTY) */}
        <div id="create-users-section" className="dashboard-grid">

          {/* CREATE STUDENT USER */}
          <CreateStudentCard
            title="Create Student User"
            subtitle="Create student login credentials so the student can sign in on the portal."
            onCreated={async () => {
              await loadData();
            }}
          />

          {/* CREATE FACULTY */}
          <MotionCard className="dashboard-card">

            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <UserPlus size={20} aria-hidden="true" />
              <span>Create Faculty</span>
            </h2>

            <form
              onSubmit={createFaculty}
              className="dashboard-form"
            >

              <label>Faculty Name</label>

              <input
                type="text"
                placeholder="Enter Faculty Name"
                value={facultyForm.name}
                onChange={(e) =>
                  setFacultyForm({
                    ...facultyForm,
                    name: e.target.value,
                  })
                }
                required
              />

              <label>Email Address</label>

              <input
                type="email"
                placeholder="Enter Faculty Email"
                value={facultyForm.email}
                onChange={(e) =>
                  setFacultyForm({
                    ...facultyForm,
                    email: e.target.value,
                  })
                }
                required
              />

              <label>Password</label>

              <input
                type="password"
                placeholder="Minimum 6 characters"
                value={facultyForm.password}
                onChange={(e) =>
                  setFacultyForm({
                    ...facultyForm,
                    password: e.target.value,
                  })
                }
                minLength={6}
                required
              />

              <label>Department</label>

              <input
                type="text"
                placeholder="Example: MCA"
                value={facultyForm.department}
                onChange={(e) =>
                  setFacultyForm({
                    ...facultyForm,
                    department: e.target.value,
                  })
                }
                required
              />

              <button
                type="submit"
                disabled={actionLoading}
              >
                <UserPlus size={16} aria-hidden="true" />
                <span>{actionLoading ? "Please wait..." : "Create Faculty"}</span>
              </button>

            </form>

          </MotionCard>

        </div>

        {/* CREATE SUBJECT */}
        <MotionCard id="create-subject-section" className="dashboard-card">

          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BookOpen size={20} aria-hidden="true" />
            <span>Create Subject</span>
          </h2>

            <form
              onSubmit={createSubject}
              className="dashboard-form"
            >

              <label>Subject Name</label>

              <input
                type="text"
                placeholder="Enter Subject Name"
                value={subjectForm.name}
                onChange={(e) =>
                  setSubjectForm({
                    ...subjectForm,
                    name: e.target.value,
                  })
                }
                required
              />

              <label>Subject Code</label>

              <input
                type="text"
                placeholder="Example: DBMS101"
                value={subjectForm.subjectCode}
                onChange={(e) =>
                  setSubjectForm({
                    ...subjectForm,
                    subjectCode: e.target.value,
                  })
                }
                required
              />

              <label>Semester</label>

              <input
                type="number"
                min="1"
                value={subjectForm.semester}
                onChange={(e) =>
                  setSubjectForm({
                    ...subjectForm,
                    semester: e.target.value,
                  })
                }
                required
              />

              <label>Department</label>

              <input
                type="text"
                value={subjectForm.department}
                onChange={(e) =>
                  setSubjectForm({
                    ...subjectForm,
                    department: e.target.value,
                  })
                }
                required
              />

              <label>Assign Faculty</label>

              <select
                value={subjectForm.facultyId}
                onChange={(e) =>
                  setSubjectForm({
                    ...subjectForm,
                    facultyId: e.target.value,
                  })
                }
              >

                <option value="">
                  Select Faculty (Optional)
                </option>

                {faculty.map((item) => (
                  <option
                    key={item._id}
                    value={item._id}
                  >
                    {item.name}
                  </option>
                ))}

              </select>

              <button
                type="submit"
                disabled={actionLoading}
              >
                <Plus size={16} aria-hidden="true" />
                <span>{actionLoading ? "Please wait..." : "Create Subject"}</span>
              </button>

            </form>

          </MotionCard>

        {/* FACULTY MANAGEMENT */}
        <MotionCard id="faculty-management" className="dashboard-card">

          <div className="section-title-row">
            <h2>Faculty Management ({filteredFaculty.length})</h2>
            <small style={{ color: "var(--color-muted)" }}>
              Click any faculty row to inspect detailed academic info.
            </small>
          </div>

          <div className="filter-toolbar">
            <div className="filter-search-wrap">
              <Search size={15} className="filter-search-icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search faculty name, email, or department..."
                value={facultySearch}
                onChange={(e) => setFacultySearch(e.target.value)}
                aria-label="Search faculty records"
              />
            </div>
            <select
              value={facultyDeptFilter}
              onChange={(e) => setFacultyDeptFilter(e.target.value)}
              aria-label="Filter faculty by department"
            >
              <option value="">All Departments</option>
              {departmentFilterNames.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th style={{ minWidth: "150px" }}>Name</th>
                  <th style={{ minWidth: "180px" }}>Email</th>
                  <th style={{ minWidth: "120px" }}>Department</th>
                  <th style={{ minWidth: "90px" }}>Role</th>
                  <th style={{ minWidth: "200px" }}>Actions</th>
                </tr>
              </thead>

              <tbody>

                {filteredFaculty.map((item) => (
                  <tr
                    key={item._id}
                    className="clickable-row"
                    onClick={() =>
                      setSelectedUserDetail({ ...item, userType: "faculty" })
                    }
                  >

                    <td>
                      <div className="table-user-cell">
                        <UserAvatar
                          src={item.profilePhoto}
                          name={item.name}
                          size={34}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPhotoPreviewUser(item);
                          }}
                        />
                        <strong>{item.name}</strong>
                      </div>
                    </td>
                    <td>{item.email}</td>
                    <td>{item.department || "N/A"}</td>
                    <td>{item.role}</td>

                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="view-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUserDetail({ ...item, userType: "faculty" });
                          }}
                          title="View faculty details"
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          className="edit-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditFaculty(item);
                          }}
                          disabled={actionLoading}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          className="danger-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteFaculty(item);
                          }}
                          disabled={actionLoading}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {filteredFaculty.length === 0 && (
            <p className="empty-state">No matching faculty records found.</p>
          )}

        </MotionCard>

        {/* STUDENT MANAGEMENT */}
        <MotionCard id="student-management" className="dashboard-card">

          <div className="section-title-row">
            <h2>Student Management ({filteredStudents.length})</h2>
            <small style={{ color: "var(--color-muted)" }}>
              Click any student row to inspect profile and academic summary.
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
                aria-label="Search student records"
              />
            </div>
            <select
              value={studentDeptFilter}
              onChange={(e) => setStudentDeptFilter(e.target.value)}
              aria-label="Filter students by department"
            >
              <option value="">All Departments</option>
              {departmentFilterNames.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th style={{ minWidth: "150px" }}>Name</th>
                  <th style={{ minWidth: "180px" }}>Email</th>
                  <th style={{ minWidth: "130px" }}>Enrollment</th>
                  <th style={{ minWidth: "120px" }}>Department</th>
                  <th style={{ minWidth: "200px" }}>Actions</th>
                </tr>
              </thead>

              <tbody>

                {paginatedStudents.map((item) => (
                  <tr
                    key={item._id}
                    className="clickable-row"
                    onClick={() =>
                      setSelectedUserDetail({ ...item, userType: "student" })
                    }
                  >

                    <td>
                      <div className="table-user-cell">
                        <UserAvatar
                          src={item.profilePhoto}
                          name={item.name}
                          size={34}
                          onClick={(e) => {
                            e.stopPropagation();
                            setPhotoPreviewUser(item);
                          }}
                        />
                        <strong>{item.name}</strong>
                      </div>
                    </td>
                    <td>{item.email}</td>
                    <td>{item.enrollmentNumber || "N/A"}</td>
                    <td>{item.department || "N/A"}</td>

                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="view-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedUserDetail({ ...item, userType: "student" });
                          }}
                          title="View student details"
                        >
                          <Eye size={13} aria-hidden="true" />
                          <span>View</span>
                        </button>

                        <button
                          type="button"
                          className="edit-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            startEditStudent(item);
                          }}
                          disabled={actionLoading}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>

                        <button
                          type="button"
                          className="danger-button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteStudent(item);
                          }}
                          disabled={actionLoading}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {filteredStudents.length === 0 && (
            <p className="empty-state">No matching students found.</p>
          )}

          <PaginationControls
            page={safeStudentPage}
            totalPages={totalStudentPages}
            totalItems={filteredStudents.length}
            pageSize={TABLE_PAGE_SIZE}
            onPageChange={setStudentPage}
            itemLabel="students"
          />

          {filteredStudents.length > 0 && (
            <div style={{ marginTop: 22, paddingTop: 18, borderTop: "1px solid var(--color-border)" }}>
              <div className="section-title-row" style={{ marginBottom: 8 }}>
                <h3 style={{ margin: 0 }}>
                  Student Marks &amp; Attendance Cards ({filteredStudents.length})
                </h3>
                <small style={{ color: "var(--color-muted)" }}>
                  Click or tap any student card to flip 3D and view marks &amp; attendance.
                </small>
              </div>
              <div className="slwm-flip-grid">
                {paginatedStudentCards.map((item) => {
                  const metrics = studentMetricsMap.get(String(item._id));
                  return (
                    <StudentFlipCard
                      key={`flip-${item._id}`}
                      title={item.name}
                      subtitle={item.email}
                      metaLine={[item.enrollmentNumber || "No Enrollment", item.department || "General"].join(" · ")}
                      avatarSrc={item.profilePhoto}
                      avatarName={item.name}
                      practicalText={metrics?.practicalText || "No reviewed labs"}
                      mcqText={metrics?.mcqText || "No MCQ scores"}
                      attendancePctText={metrics?.attendancePctText || "0%"}
                      attendanceDetail={metrics?.attendanceDetail || "0/0 sessions"}
                      onViewDetails={() => setSelectedUserDetail({ ...item, userType: "student" })}
                      onPreviewPhoto={() => setPhotoPreviewUser(item)}
                    />
                  );
                })}
              </div>
              <PaginationControls
                page={safeStudentCardPage}
                totalPages={totalStudentCardPages}
                totalItems={filteredStudents.length}
                pageSize={CARD_PAGE_SIZE}
                onPageChange={setStudentCardPage}
                itemLabel="student cards"
              />
            </div>
          )}

        </MotionCard>

        {/* ADMIN PROFILE PHOTO MANAGEMENT (STUDENTS & FACULTY) */}
        <MotionCard id="photo-management" className="dashboard-card">
          <div className="section-title-row">
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Camera size={20} className="section-title-icon" aria-hidden="true" />
                <span>
                  Student &amp; Faculty Photo Management ({filteredPhotoUsers.length})
                </span>
              </h2>
              <small style={{ color: "var(--color-muted)" }}>
                View, preview, upload, replace, or delete profile photos for Student and Faculty accounts. Protected Admin and system records remain restricted.
              </small>
            </div>
          </div>

          <div className="filter-toolbar">
            <div className="filter-search-wrap">
              <Search size={15} className="filter-search-icon" aria-hidden="true" />
              <input
                type="search"
                placeholder="Search by name, email, role, enrollment no., or department..."
                value={photoSearch}
                onChange={(e) => setPhotoSearch(e.target.value)}
                aria-label="Filter users in photo manager"
              />
            </div>
            <select
              value={photoRoleFilter}
              onChange={(e) => setPhotoRoleFilter(e.target.value)}
              aria-label="Filter photo manager by role"
            >
              <option value="all">All Roles (Students &amp; Faculty)</option>
              <option value="student">Students Only</option>
              <option value="faculty">Faculty Only</option>
            </select>
            <select
              value={photoDeptFilter}
              onChange={(e) => setPhotoDeptFilter(e.target.value)}
              aria-label="Filter photo manager by department"
            >
              <option value="">All Departments</option>
              {departmentFilterNames.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          {filteredPhotoUsers.length === 0 ? (
            <p className="empty-state">
              No student or faculty profiles match your current filters.
            </p>
          ) : (
            <>
              <div className="slwm-photo-gallery-grid">
                {paginatedPhotoUsers.map((item) => {
                  const roleLabel = String(item.role || "user").toUpperCase();
                  const detailLine = [
                    item.enrollmentNumber,
                    item.department || "General",
                  ]
                    .filter(Boolean)
                    .join(" · ");

                  return (
                    <ProfilePhotoCard
                      key={`${item._id}-${item.profilePhoto || "none"}`}
                      targetUser={item}
                      targetUserId={item._id}
                      compact
                      title={item.name}
                      roleLabel={roleLabel}
                      subtitle={item.email}
                      metaLine={detailLine}
                      onPhotoUpdated={async (updated) => {
                        await loadData();
                        setSelectedUserDetail((prev) =>
                          prev && String(prev._id) === String(item._id)
                            ? {
                                ...prev,
                                profilePhoto: updated?.profilePhoto || "",
                              }
                            : prev
                        );
                      }}
                    />
                  );
                })}
              </div>
              <PaginationControls
                page={safePhotoPage}
                totalPages={totalPhotoPages}
                totalItems={filteredPhotoUsers.length}
                pageSize={CARD_PAGE_SIZE}
                onPageChange={setPhotoPage}
                itemLabel="profiles"
              />
            </>
          )}
        </MotionCard>

        {/* SYLLABUS BUILDER & READING ANALYTICS */}
        <SyllabusManagerPanel
          role="admin"
          subjects={subjects}
          students={students}
        />

        {/* MONTHLY FEEDBACK FORM MANAGEMENT */}
        <MonthlyFeedbackAdminPanel
          subjects={subjects}
          faculty={faculty}
          students={students}
        />

        {/* SUBJECT MANAGEMENT */}
        <MotionCard id="subject-management" className="dashboard-card">

          <h2>Subject Management</h2>

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th style={{ minWidth: "160px" }}>Subject</th>
                  <th style={{ minWidth: "110px" }}>Code</th>
                  <th style={{ minWidth: "85px" }}>Semester</th>
                  <th style={{ minWidth: "120px" }}>Department</th>
                  <th style={{ minWidth: "140px" }}>Faculty</th>
                  <th style={{ minWidth: "145px" }}>Actions</th>
                </tr>
              </thead>

              <tbody>

                {subjects.map((item) => (
                  <tr key={item._id}>

                    <td>{item.name}</td>
                    <td>{item.subjectCode}</td>
                    <td>{item.semester}</td>
                    <td>{item.department}</td>
                    <td>
                      {item.facultyId?.name || "Not Assigned"}
                    </td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="edit-button"
                          onClick={() => startEditSubject(item)}
                          disabled={actionLoading}
                        >
                          <Pencil size={13} aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          className="danger-button"
                          onClick={() => deleteSubject(item)}
                          disabled={actionLoading}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {subjects.length === 0 && (
            <p>No subjects available.</p>
          )}

        </MotionCard>

        {/* PRACTICAL ASSIGNMENTS */}
        <MotionCard id="practical-assignments" className="dashboard-card">

          <h2>Practical Assignments</h2>

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th style={{ minWidth: "160px" }}>Title</th>
                  <th style={{ minWidth: "140px" }}>Subject</th>
                  <th style={{ minWidth: "140px" }}>Faculty</th>
                  <th style={{ minWidth: "140px" }}>Deadline</th>
                  <th style={{ minWidth: "80px" }}>Marks</th>
                  <th style={{ minWidth: "90px" }}>Students</th>
                </tr>
              </thead>

              <tbody>

                {practicals.map((item) => (
                  <tr key={item._id}>

                    <td>{item.title}</td>
                    <td>{item.subjectId?.name || "N/A"}</td>
                    <td>{item.facultyId?.name || "N/A"}</td>
                    <td>{formatDate(item.dueDate)}</td>
                    <td>{item.maxMarks}</td>
                    <td>{item.assignedStudents?.length || 0}</td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {practicals.length === 0 && (
            <p>No practical assignments found.</p>
          )}

        </MotionCard>

        {/* STUDENT SUBMISSION OVERVIEW */}
        <MotionCard id="submission-overview" className="dashboard-card">

          <h2>Student Submission Overview ({submissions.length})</h2>

          <div className="table-scroll">

            <table>

              <thead>
                <tr>
                  <th style={{ minWidth: "150px" }}>Student</th>
                  <th style={{ minWidth: "160px" }}>Practical</th>
                  <th style={{ minWidth: "110px" }}>Status</th>
                  <th style={{ minWidth: "80px" }}>Marks</th>
                  <th style={{ minWidth: "160px" }}>Feedback</th>
                  <th style={{ minWidth: "140px" }}>Submitted Date</th>
                </tr>
              </thead>

              <tbody>

                {paginatedSubmissions.map((item) => (
                  <tr key={item._id}>

                    <td>
                      {item.studentId?.name || "N/A"}
                    </td>

                    <td>{item.practicalTitle}</td>

                    <td>
                      <span
                        className={`status-badge ${item.status}`}
                      >
                        {item.status}
                      </span>
                    </td>

                    <td>{item.marks ?? "Pending"}</td>

                    <td>{item.feedback || "No feedback"}</td>

                    <td>{formatDate(item.submittedAt)}</td>

                  </tr>
                ))}

              </tbody>

            </table>

          </div>

          {submissions.length === 0 && (
            <p>No submissions available.</p>
          )}

          <PaginationControls
            page={safeSubmissionPage}
            totalPages={totalSubmissionPages}
            totalItems={submissions.length}
            pageSize={TABLE_PAGE_SIZE}
            onPageChange={setSubmissionPage}
            itemLabel="submissions"
          />

        </MotionCard>

      </main>

      {/* EDIT FACULTY MODAL */}
      <MotionModal
        open={Boolean(editingFacultyId)}
        onClose={actionLoading ? undefined : cancelEditFaculty}
        ariaLabel="Edit Faculty"
      >
        <div className="admin-modal-header">
          <div>
            <h2>Edit Faculty</h2>
            <p>Update faculty account information.</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={cancelEditFaculty}
            disabled={actionLoading}
            aria-label="Close Edit Faculty Modal"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={updateFaculty} className="dashboard-form">
          <label>Faculty Name</label>
          <input
            type="text"
            value={editFacultyForm.name}
            onChange={(e) =>
              setEditFacultyForm({ ...editFacultyForm, name: e.target.value })
            }
            required
          />

          <label>Email Address</label>
          <input
            type="email"
            value={editFacultyForm.email}
            onChange={(e) =>
              setEditFacultyForm({ ...editFacultyForm, email: e.target.value })
            }
            required
          />

          <label>Department</label>
          <input
            type="text"
            value={editFacultyForm.department}
            onChange={(e) =>
              setEditFacultyForm({
                ...editFacultyForm,
                department: e.target.value,
              })
            }
            required
          />

          <label>New Password (Optional)</label>
          <input
            type="password"
            placeholder="Leave blank to keep current password"
            value={editFacultyForm.password}
            onChange={(e) =>
              setEditFacultyForm({ ...editFacultyForm, password: e.target.value })
            }
            minLength={editFacultyForm.password ? 6 : undefined}
          />

          <div className="admin-modal-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={cancelEditFaculty}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="edit-button"
              disabled={actionLoading}
            >
              <Save size={15} aria-hidden="true" />
              <span>{actionLoading ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </MotionModal>

      {/* EDIT STUDENT MODAL */}
      <MotionModal
        open={Boolean(editingStudentId)}
        onClose={actionLoading ? undefined : cancelEditStudent}
        ariaLabel="Edit Student"
      >
        <div className="admin-modal-header">
          <div>
            <h2>Edit Student</h2>
            <p>Update student account information.</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={cancelEditStudent}
            disabled={actionLoading}
            aria-label="Close Edit Student Modal"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={updateStudent} className="dashboard-form">
          <label>Student Name</label>
          <input
            type="text"
            value={editStudentForm.name}
            onChange={(e) =>
              setEditStudentForm({ ...editStudentForm, name: e.target.value })
            }
            required
          />

          <label>Email Address</label>
          <input
            type="email"
            value={editStudentForm.email}
            onChange={(e) =>
              setEditStudentForm({ ...editStudentForm, email: e.target.value })
            }
            required
          />

          <label>Enrollment Number</label>
          <input
            type="text"
            value={editStudentForm.enrollmentNumber}
            onChange={(e) =>
              setEditStudentForm({
                ...editStudentForm,
                enrollmentNumber: e.target.value,
              })
            }
          />

          <label>Department</label>
          <input
            type="text"
            value={editStudentForm.department}
            onChange={(e) =>
              setEditStudentForm({
                ...editStudentForm,
                department: e.target.value,
              })
            }
          />

          <label>New Password (Optional)</label>
          <input
            type="password"
            placeholder="Leave blank to keep current password"
            value={editStudentForm.password}
            onChange={(e) =>
              setEditStudentForm({ ...editStudentForm, password: e.target.value })
            }
            minLength={editStudentForm.password ? 6 : undefined}
          />

          <div className="admin-modal-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={cancelEditStudent}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="edit-button"
              disabled={actionLoading}
            >
              <Save size={15} aria-hidden="true" />
              <span>{actionLoading ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </MotionModal>

      {/* EDIT SUBJECT MODAL */}
      <MotionModal
        open={Boolean(editingSubjectId)}
        onClose={actionLoading ? undefined : cancelEditSubject}
        ariaLabel="Edit Subject"
      >
        <div className="admin-modal-header">
          <div>
            <h2>Edit Subject</h2>
            <p>Update subject details and assigned faculty.</p>
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={cancelEditSubject}
            disabled={actionLoading}
            aria-label="Close Edit Subject Modal"
            title="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={updateSubject} className="dashboard-form">
          <label>Subject Name</label>
          <input
            type="text"
            value={editSubjectForm.name}
            onChange={(e) =>
              setEditSubjectForm({ ...editSubjectForm, name: e.target.value })
            }
            required
          />

          <label>Subject Code</label>
          <input
            type="text"
            value={editSubjectForm.subjectCode}
            onChange={(e) =>
              setEditSubjectForm({
                ...editSubjectForm,
                subjectCode: e.target.value,
              })
            }
            required
          />

          <label>Semester</label>
          <input
            type="number"
            min="1"
            step="1"
            value={editSubjectForm.semester}
            onChange={(e) =>
              setEditSubjectForm({
                ...editSubjectForm,
                semester: e.target.value,
              })
            }
            required
          />

          <label>Department</label>
          <input
            type="text"
            value={editSubjectForm.department}
            onChange={(e) =>
              setEditSubjectForm({
                ...editSubjectForm,
                department: e.target.value,
              })
            }
            required
          />

          <label>Assign Faculty</label>
          <select
            value={editSubjectForm.facultyId}
            onChange={(e) =>
              setEditSubjectForm({
                ...editSubjectForm,
                facultyId: e.target.value,
              })
            }
          >
            <option value="">Not Assigned</option>
            {faculty.map((item) => (
              <option key={item._id} value={item._id}>
                {item.name}
              </option>
            ))}
          </select>

          <div className="admin-modal-actions">
            <button
              type="button"
              className="cancel-button"
              onClick={cancelEditSubject}
              disabled={actionLoading}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="edit-button"
              disabled={actionLoading}
            >
              <Save size={15} aria-hidden="true" />
              <span>{actionLoading ? "Saving..." : "Save Changes"}</span>
            </button>
          </div>
        </form>
      </MotionModal>

      {/* ADMIN USER DETAIL MODAL (FACULTY / STUDENT) */}
      <MotionModal
        open={Boolean(selectedUserDetail)}
        onClose={() => setSelectedUserDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="User Details"
      >
        {selectedUserDetail && (() => {
          const isFaculty = selectedUserDetail.userType === "faculty";
          const assignedSubs = isFaculty
            ? subjects.filter(
                (s) =>
                  String(s.facultyId?._id || s.facultyId) ===
                  String(selectedUserDetail._id)
              )
            : [];
          const studentSubs = !isFaculty
            ? submissions.filter(
                (s) =>
                  String(s.studentId?._id || s.studentId) ===
                  String(selectedUserDetail._id)
              )
            : [];
          const studentMcqs = !isFaculty
            ? quizAttempts.filter(
                (a) =>
                  String(a.studentId?._id || a.studentId) ===
                  String(selectedUserDetail._id)
              )
            : [];

          return (
            <div>
              <div className="admin-modal-header">
                <div className="table-user-cell">
                  <UserAvatar
                    src={selectedUserDetail.profilePhoto}
                    name={selectedUserDetail.name}
                    size={54}
                    onClick={() => setPhotoPreviewUser(selectedUserDetail)}
                  />
                  <div>
                    <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span>{selectedUserDetail.name}</span>
                    </h2>
                    <p>{selectedUserDetail.email}</p>
                  </div>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setSelectedUserDetail(null)}
                  aria-label="Close user details"
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </div>

              {String(selectedUserDetail.role || "").toLowerCase() !== "admin" && (
                <div style={{ marginBottom: 16 }}>
                  <ProfilePhotoCard
                    key={`${selectedUserDetail._id}-${selectedUserDetail.profilePhoto || "none"}`}
                    targetUser={selectedUserDetail}
                    targetUserId={selectedUserDetail._id}
                    compact
                    title="Manage User Profile Photo"
                    subtitle={`Authorized ${String(
                      selectedUserDetail.role || "user"
                    ).toUpperCase()} photo management`}
                    onPhotoUpdated={async (updated) => {
                      await loadData();
                      setSelectedUserDetail((prev) =>
                        prev &&
                        String(prev._id) === String(selectedUserDetail._id)
                          ? { ...prev, profilePhoto: updated?.profilePhoto || "" }
                          : prev
                      );
                    }}
                  />
                </div>
              )}

              <div className="detail-grid">
                <div className="detail-field-card">
                  <small>
                    <Mail size={13} aria-hidden="true" /> Email
                  </small>
                  <strong>{selectedUserDetail.email}</strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <ShieldCheck size={13} aria-hidden="true" /> Role
                  </small>
                  <strong style={{ textTransform: "capitalize" }}>
                    {selectedUserDetail.role}
                  </strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <Building2 size={13} aria-hidden="true" /> Department
                  </small>
                  <strong>{selectedUserDetail.department || "Not assigned"}</strong>
                </div>
                <div className="detail-field-card">
                  <small>
                    <CheckCircle2 size={13} aria-hidden="true" /> Account Status
                  </small>
                  <strong>Active</strong>
                </div>
                {!isFaculty && (
                  <div className="detail-field-card">
                    <small>
                      <GraduationCap size={13} aria-hidden="true" /> Enrollment Number
                    </small>
                    <strong>{selectedUserDetail.enrollmentNumber || "N/A"}</strong>
                  </div>
                )}
                <div className="detail-field-card">
                  <small>
                    <Clock3 size={13} aria-hidden="true" /> Registered On
                  </small>
                  <strong>{formatDate(selectedUserDetail.createdAt)}</strong>
                </div>
              </div>

              <div style={{ marginTop: 16 }}>
                {isFaculty ? (
                  <>
                    <h3 style={{ marginBottom: 8 }}>
                      Assigned Subjects ({assignedSubs.length})
                    </h3>
                    {assignedSubs.length === 0 ? (
                      <p className="empty-state">No subjects assigned yet.</p>
                    ) : (
                      <div className="activity-timeline-list">
                        {assignedSubs.map((sub) => (
                          <div key={sub._id} className="activity-timeline-item">
                            <span className="activity-dot is-teal" />
                            <div className="activity-body">
                              <strong>
                                {sub.name} ({sub.subjectCode})
                              </strong>
                              <small>
                                Semester {sub.semester} · {sub.department}
                              </small>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : (
                  <div className="quiz-review-summary-grid" style={{ marginTop: 12 }}>
                    <div className="quiz-review-stat">
                      <small>Lab Submissions</small>
                      <strong>{studentSubs.length}</strong>
                    </div>
                    <div className="quiz-review-stat">
                      <small>Reviewed Labs</small>
                      <strong>
                        {
                          studentSubs.filter(
                            (sub) =>
                              String(sub.status || "").toLowerCase() === "reviewed"
                          ).length
                        }
                      </strong>
                    </div>
                    <div className="quiz-review-stat">
                      <small>MCQ Attempts</small>
                      <strong>{studentMcqs.length}</strong>
                    </div>
                  </div>
                )}
              </div>

              <div className="admin-modal-actions" style={{ marginTop: 18 }}>
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => setSelectedUserDetail(null)}
                >
                  Close
                </button>
                <button
                  type="button"
                  className="edit-button"
                  onClick={() => {
                    const record = selectedUserDetail;
                    setSelectedUserDetail(null);
                    if (isFaculty) startEditFaculty(record);
                    else startEditStudent(record);
                  }}
                >
                  <Pencil size={14} aria-hidden="true" />
                  <span>{isFaculty ? "Edit Faculty" : "Edit Student"}</span>
                </button>
                <button
                  type="button"
                  className="danger-button"
                  disabled={actionLoading}
                  onClick={async () => {
                    const record = selectedUserDetail;
                    setSelectedUserDetail(null);
                    if (isFaculty) await deleteFaculty(record);
                    else await deleteStudent(record);
                  }}
                >
                  <Trash2 size={14} aria-hidden="true" />
                  <span>{isFaculty ? "Delete Faculty" : "Delete Student"}</span>
                </button>
              </div>
            </div>
          );
        })()}
      </MotionModal>

      {/* ADMIN DEPARTMENT DETAIL MODAL */}
      <MotionModal
        open={Boolean(selectedDepartmentDetail)}
        onClose={() => setSelectedDepartmentDetail(null)}
        maxWidthClass="practical-edit-modal"
        ariaLabel="Department Details"
      >
        {selectedDepartmentDetail && (
          <div>
            <div className="admin-modal-header">
              <div>
                <h2>Department: {selectedDepartmentDetail.name}</h2>
                <p>Faculty, students, and subjects under this academic department.</p>
              </div>
              <button
                type="button"
                className="modal-close"
                onClick={() => setSelectedDepartmentDetail(null)}
                aria-label="Close department details"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="quiz-review-summary-grid">
              <div className="quiz-review-stat">
                <small>Faculty</small>
                <strong>{selectedDepartmentDetail.facultyMembers.length}</strong>
              </div>
              <div className="quiz-review-stat">
                <small>Students</small>
                <strong>{selectedDepartmentDetail.studentMembers.length}</strong>
              </div>
              <div className="quiz-review-stat">
                <small>Subjects</small>
                <strong>{selectedDepartmentDetail.subjects.length}</strong>
              </div>
              <div className="quiz-review-stat">
                <small>Practicals</small>
                <strong>{selectedDepartmentDetail.practicalsCount}</strong>
              </div>
            </div>

            <h3 style={{ marginTop: 14 }}>
              Subjects ({selectedDepartmentDetail.subjects.length})
            </h3>
            {selectedDepartmentDetail.subjects.length === 0 ? (
              <p className="empty-state">No subjects listed in this department.</p>
            ) : (
              <div className="activity-timeline-list" style={{ marginBottom: 14 }}>
                {selectedDepartmentDetail.subjects.map((sub) => (
                  <div key={sub._id} className="activity-timeline-item">
                    <span className="activity-dot is-indigo" />
                    <div className="activity-body">
                      <strong>
                        {sub.name} ({sub.subjectCode})
                      </strong>
                      <small>
                        Semester {sub.semester} · Faculty:{" "}
                        {sub.facultyId?.name || "Not Assigned"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <h3>Faculty ({selectedDepartmentDetail.facultyMembers.length})</h3>
            {selectedDepartmentDetail.facultyMembers.length === 0 ? (
              <p className="empty-state">No faculty members in this department.</p>
            ) : (
              <div className="activity-timeline-list">
                {selectedDepartmentDetail.facultyMembers.map((f) => (
                  <div key={f._id} className="activity-timeline-item">
                    <span className="activity-dot is-teal" />
                    <div className="activity-body">
                      <strong>{f.name}</strong>
                      <small>{f.email}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="admin-modal-actions" style={{ marginTop: 18 }}>
              <button
                type="button"
                className="cancel-button"
                onClick={() => setSelectedDepartmentDetail(null)}
              >
                Close
              </button>
            </div>
          </div>
        )}
      </MotionModal>

      <PhotoPreviewModal
        open={Boolean(photoPreviewUser)}
        onClose={() => setPhotoPreviewUser(null)}
        user={photoPreviewUser}
      />

    </div>
  );
};

export default AdminDashboard;
