import { useEffect, useState } from "react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import DashboardHeader from "../components/DashboardHeader";
import CreateStudentCard from "../components/CreateStudentCard";
import AnimatedCounter from "../components/AnimatedCounter";
import HeroBanner from "../components/HeroBanner";
import AIStudyPromoCard from "../components/AIStudyPromoCard";
import heroFacultyImg from "../assets/backgrounds/hero-faculty.webp";
import {
  BadgeCheck,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Download,
  LoaderCircle,
  TrendingUp,
  Trophy,
  Users,
} from "lucide-react";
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
  const navigate = useNavigate();

  // Dashboard Data
  const [subjects, setSubjects] = useState([]);
  const [practicals, setPracticals] = useState([]);
  const [students, setStudents] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [totalSubmissionsCount, setTotalSubmissionsCount] = useState(0);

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

      const [subjectRes, practicalRes, studentRes, quizRes] =
        await Promise.all([
          api.get("/subjects"),
          api.get("/practicals"),
          api.get("/users/students"),
          api.get("/quizzes"),
        ]);

      const loadedPracticals = practicalRes.data.practicals || [];
      setSubjects(subjectRes.data.subjects || []);
      setPracticals(loadedPracticals);
      setStudents(studentRes.data.students || []);

      // Load total student submission counts across faculty practicals
      const submissionCountGroups = await Promise.all(
        loadedPracticals.map(async (practicalItem) => {
          try {
            const subRes = await api.get(`/submissions/practical/${practicalItem._id}`);
            return (subRes.data.submissions || []).length;
          } catch {
            return 0;
          }
        })
      );
      setTotalSubmissionsCount(
        submissionCountGroups.reduce((acc, count) => acc + count, 0)
      );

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

      setMessage("Practical created successfully!");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to create practical"
      );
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

      setMessage("Practical updated successfully!");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to update practical"
      );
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

      setMessage("Practical deleted successfully!");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to delete practical"
      );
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
      setError(
        err.response?.data?.message ||
        "Unable to load submissions"
      );
    } finally {
      setLoading(false);
    }
  };

  // Give Marks and Feedback
  const submitReview = async (submissionId) => {
    const data = reviewData[submissionId];

    if (data?.marks === undefined || data.marks === "") {
      setError("Please enter marks");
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
      setError(`Marks must be between 0 and ${maxMarks}`);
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

      setMessage(
        "✅ Marks and feedback submitted successfully!"
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Failed to submit marks and feedback"
      );
    } finally {
      setReviewLoadingId("");
    }
  };

  // Download PDF or Image
  const downloadFile = async (
    submissionId,
    fileType,
    fileName,
    imageIndex = null
  ) => {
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
      let errorMessage = err.message || "Download failed";

      if (err.response?.data instanceof Blob) {
        try {
          const errorData = JSON.parse(
            await err.response.data.text()
          );

          errorMessage =
            errorData.message || errorMessage;
        } catch {
          // Keep original error message
        }
      }

      setError(errorMessage);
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
      setError(
        err.message || "Unable to preview image"
      );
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

          <div className="dashboard-card">
            <h3><AnimatedCounter value={subjects.length} /></h3>
            <p>My Subjects</p>
          </div>

          <div className="dashboard-card">
            <h3><AnimatedCounter value={practicals.length} /></h3>
            <p>Assigned Practicals</p>
          </div>

          <div className="dashboard-card">
            <h3><AnimatedCounter value={totalSubmissionsCount} /></h3>
            <p>Student Submissions</p>
          </div>

          <div className="dashboard-card">
            <h3><AnimatedCounter value={students.length} /></h3>
            <p>Total Students</p>
          </div>

        </div>

        <AIStudyPromoCard role="faculty" />

        {/* LIVE HIGHLIGHTS: UPCOMING PRACTICALS & RECENT QUIZ SUBMISSIONS */}
        <section className="highlights-grid" aria-label="Faculty Highlights">
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Active Practical Deadlines</h3>
            {practicals.length === 0 ? (
              <p className="empty-state">No practical assignments created yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {practicals.slice(0, 4).map((item) => (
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
            <h3>Recent MCQ Attempts</h3>
            {quizAttempts.length === 0 ? (
              <p className="empty-state">No student quiz attempts recorded yet.</p>
            ) : (
              <div className="activity-timeline-list">
                {quizAttempts.slice(0, 4).map((attempt) => (
                  <div key={attempt._id} className="activity-timeline-item">
                    <span className="activity-dot" />
                    <div className="activity-body">
                      <strong>
                        {attempt.studentId?.name || "Student"} · {attempt.quizTitle || "MCQ"}
                      </strong>
                      <small>
                        Score: {attempt.score ?? 0}/{attempt.totalMarks ?? 0} ·{" "}
                        {attempt.subjectName || "N/A"}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* FACULTY MCQ ANALYTICS */}
        <section className="dashboard-card" style={{ marginTop: "20px" }}>
          <div className="section-title-row" style={{ alignItems: "center", flexWrap: "wrap", gap: "12px" }}>
            <div>
              <h2 style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <BarChart3 size={22} /> MCQ Analytics
              </h2>
              <p style={{ margin: "5px 0 0", color: "var(--text-secondary, #64748b)" }}>
                Performance from your own MCQ tests. Pass rate uses the 50% threshold.
              </p>
            </div>
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              <button
                type="button"
                className="view-button"
                onClick={loadData}
                disabled={analyticsLoading}
              >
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
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", gap: "16px", marginTop: "20px" }}>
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
                        <div data-gsap-bar="y" title={`${month.label}: ${month.count} completed attempts`} style={{ width: "100%", maxWidth: "34px", height: `${barHeight}px`, background: "#3978c5", borderRadius: "6px 6px 2px 2px" }} />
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
                        <div style={{ height: "9px", borderRadius: "10px", background: "#e2e8f0", overflow: "hidden" }}>
                          <div data-gsap-bar="x" style={{ height: "100%", width: `${Math.min(100, Math.max(0, item.average))}%`, background: "#16a085", borderRadius: "10px" }} />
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
        </section>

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
          <section className="dashboard-card">

            <h2>Create Practical</h2>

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
              {loading ? "Creating..." : "Create Practical"}
            </button>

          </form>

          </section>

          {/* CREATE STUDENT USER */}
          <CreateStudentCard
            title="Create Student User"
            subtitle="Create student login credentials so new students can sign in directly."
            onCreated={async () => {
              await loadData();
            }}
          />
        </div>

        {/* REGISTERED STUDENTS */}
        <section className="dashboard-card">
          <div className="section-title-row">
            <h2>
              <Users size={20} className="section-title-icon" aria-hidden="true" />
              <span>Registered Students ({students.length})</span>
            </h2>
          </div>

          {students.length === 0 ? (
            <p className="empty-state">No students created yet. Use Create Student User above.</p>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: "150px" }}>Name</th>
                    <th style={{ minWidth: "190px" }}>Email</th>
                    <th style={{ minWidth: "130px" }}>Enrollment No.</th>
                    <th style={{ minWidth: "120px" }}>Department</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map((student) => (
                    <tr key={student._id}>
                      <td>{student.name}</td>
                      <td>{student.email}</td>
                      <td>{student.enrollmentNumber || "N/A"}</td>
                      <td>{student.department || "N/A"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* MY PRACTICALS */}
        <section id="practical-assignments" className="dashboard-card">

          <h2>My Practicals</h2>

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
                </small>

              </div>

              <div className="practical-actions">

                <button
                  type="button"
                  className="edit-button"
                  onClick={() => startEditPractical(item)}
                >
                  Edit
                </button>

                <button
                  type="button"
                  className="view-button"
                  onClick={() => viewSubmissions(item._id)}
                >
                  View Submissions
                </button>

                <button
                  type="button"
                  className="danger-button"
                  onClick={() => deletePractical(item._id)}
                >
                  Delete
                </button>

              </div>

            </div>
          ))}

          {!practicals.length && (
            <p>No practicals created yet.</p>
          )}

        </section>

        {/* STUDENT SUBMISSIONS */}
        <section id="student-submissions" className="dashboard-card">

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

          {submissions.map((item) => (
            <div
              className="submission-item"
              key={item._id}
            >

              {/* STUDENT DETAILS */}
              <div className="submission-details">

                <h3>
                  {item.studentId?.name || "Student"}
                </h3>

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

        </section>

      </main>

      {/* IMAGE PREVIEW MODAL */}
      {previewImageUrl && (
        <div
          className="image-preview-overlay"
          onClick={closeImagePreview}
        >
          <div
            className="image-preview-modal"
            onClick={(e) => e.stopPropagation()}
          >

            <div className="image-preview-header">
              <h3>{previewImageName}</h3>

              <button
                type="button"
                onClick={closeImagePreview}
                aria-label="Close image preview"
              >
                ✕
              </button>
            </div>

            <img
              src={previewImageUrl}
              alt={previewImageName}
              className="image-preview-full"
            />

            <button
              type="button"
              className="download-button"
              onClick={closeImagePreview}
            >
              Close Preview
            </button>

          </div>
        </div>
      )}

      {/* EDIT PRACTICAL MODAL */}
      {editingPracticalId && (
        <div
          className="admin-modal-backdrop"
          onMouseDown={(e) => {
            if (
              e.target === e.currentTarget &&
              !editSaving
            ) {
              cancelEditPractical();
            }
          }}
        >
          <div className="admin-modal practical-edit-modal">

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
              >
                ×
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
                  {editSaving
                    ? "Saving..."
                    : "Save Changes"}
                </button>

              </div>

            </form>

          </div>
        </div>
      )}

    </div>
  );
};

export default FacultyDashboard;