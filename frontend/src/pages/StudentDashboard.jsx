
import { useEffect, useState } from "react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import DashboardHeader from "../components/DashboardHeader";
import AnimatedCounter from "../components/AnimatedCounter";
import HeroBanner from "../components/HeroBanner";
import AIStudyPromoCard from "../components/AIStudyPromoCard";
import heroStudentImg from "../assets/backgrounds/hero-student.webp";
import {
  Activity,
  CheckCircle2,
  Clock3,
  LoaderCircle,
  ImagePlus,
  FileText,
  Trophy,
  Target,
  TrendingUp,
  Download,
  BarChart3,
} from "lucide-react";

import { useNavigate } from "react-router-dom";

const StudentDashboard = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Dashboard Data
  const [practicals, setPracticals] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [quizHistoryError, setQuizHistoryError] = useState("");

  // Submission Form
  const [selectedPractical, setSelectedPractical] = useState("");
  const [pdfFile, setPdfFile] = useState(null);
  const [imageFiles, setImageFiles] = useState([]);

  // Messages and Loading
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  // Load Dashboard Data
  const loadData = async () => {
    try {
      const [practicalRes, submissionRes] = await Promise.all([
        api.get("/practicals"),
        api.get("/submissions/mine"),
      ]);

      setPracticals(practicalRes.data.practicals || []);
      setSubmissions(submissionRes.data.submissions || []);

      // Students can access only their own completed MCQ history.
      try {
        const quizHistoryRes = await api.get("/quizzes/history");
        setQuizAttempts(quizHistoryRes.data.attempts || []);
        setQuizHistoryError("");
      } catch (quizError) {
        setQuizAttempts([]);
        setQuizHistoryError(
          quizError.response?.data?.message ||
            "Unable to load your MCQ analytics"
        );
      }

      setError("");
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Unable to load dashboard"
      );
    }
  };

  useEffect(() => {
    loadData();
  }, []);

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
      await api.post("/submissions", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      setMessage("Practical submitted successfully!");

      // Reset Form State
      setSelectedPractical("");
      setPdfFile(null);
      setImageFiles([]);

      e.currentTarget.reset();

      // Refresh Dashboard Data
      await loadData();
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Submission failed"
      );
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

  const completedPracticalCount = new Set(
    submissions
      .map((item) => item.practicalId?._id || item.practicalId || item._id)
      .filter(Boolean)
      .map((id) => String(id))
  ).size;
  const practicalCompletionPercent = practicals.length
    ? Math.min(100, (completedPracticalCount / practicals.length) * 100)
    : 0;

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
            { label: "Assigned", value: practicals.length },
            { label: "Completed", value: completedPracticalCount },
            { label: "MCQs Done", value: completedQuizAttempts.length },
          ]}
        />

        {/* DASHBOARD STATISTICS */}
        <div className="dashboard-stats">

          <div className="dashboard-card">
            <h3><AnimatedCounter value={practicals.length} /></h3>
            <p>Assigned Practicals</p>
          </div>

          <div className="dashboard-card">
            <h3><AnimatedCounter value={submissions.length} /></h3>
            <p>My Submissions</p>
          </div>

          <div className="dashboard-card">
            <h3><AnimatedCounter value={completedPracticalCount} /></h3>
            <p>Completed Practicals</p>
            <div style={{ marginTop: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 12, marginBottom: 5 }}>
                <span>Completion Progress</span>
                <strong>
                  <AnimatedCounter value={practicalCompletionPercent} decimals={0} suffix="%" duration={0.7} />
                </strong>
              </div>
              <div
                role="progressbar"
                aria-label="Practical completion progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(practicalCompletionPercent)}
                style={{ height: 8, background: "var(--border-color, #e2e8f0)", borderRadius: 20, overflow: "hidden" }}
              >
                <div
                  data-gsap-bar="x"
                  style={{
                    width: `${practicalCompletionPercent}%`,
                    height: "100%",
                    background: "linear-gradient(90deg, #2563eb, #16a34a)",
                    borderRadius: 20,
                  }}
                />
              </div>
            </div>
          </div>

        </div>

        <AIStudyPromoCard role="student" />

        {/* LIVE STUDENT HIGHLIGHTS */}
        <section className="highlights-grid" aria-label="Upcoming Assignments and Recent Activity">
          <div className="dashboard-card" style={{ marginBottom: 0 }}>
            <h3>Upcoming Practical Assignments</h3>
            {practicals.length === 0 ? (
              <p className="empty-state">No practical assignments pending right now.</p>
            ) : (
              <div className="activity-timeline-list">
                {practicals.slice(0, 4).map((item) => (
                  <div key={item._id} className="activity-timeline-item">
                    <span className="activity-dot" />
                    <div className="activity-body">
                      <strong>{item.title}</strong>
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
            <h3>Recent Lab Submissions &amp; Results</h3>
            {submissions.length === 0 && completedQuizAttempts.length === 0 ? (
              <p className="empty-state">
                Submit a practical or complete an MCQ test to see your activity timeline.
              </p>
            ) : (
              <div className="activity-timeline-list">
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
                {completedQuizAttempts.slice(0, 2).map((attempt) => (
                  <div key={attempt._id} className="activity-timeline-item">
                    <span className="activity-dot is-teal" />
                    <div className="activity-body">
                      <strong>{attempt.quizId?.title || "MCQ Test"}</strong>
                      <small>
                        Score: {attempt.score ?? 0}/{attempt.totalMarks ?? 0}
                      </small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* MY MCQ ANALYTICS */}
        <section className="dashboard-card">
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
                        style={{ height: 10, background: "var(--border-color, #e2e8f0)", borderRadius: 20, overflow: "hidden" }}
                      >
                        <div
                          data-gsap-bar="x"
                          style={{ width: `${Math.max(0, Math.min(100, item.average))}%`, height: "100%", background: "#2563eb", borderRadius: 20 }}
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
                        style={{ height: 10, background: "var(--border-color, #e2e8f0)", borderRadius: 20, overflow: "hidden" }}
                      >
                        <div
                          data-gsap-bar="x"
                          style={{ width: `${(month.count / maxMonthlyCount) * 100}%`, height: "100%", background: "#16a34a", borderRadius: 20 }}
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
                      </tr>
                    </thead>
                    <tbody>
                      {completedQuizAttempts.map((attempt) => (
                        <tr key={attempt._id}>
                          <td>{attempt.quizId?.title || "MCQ Test"}</td>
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
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </section>

        {/* ERROR AND SUCCESS MESSAGES */}
        {error && (
          <p className="dashboard-error">{error}</p>
        )}

        {message && (
          <p className="dashboard-success">{message}</p>
        )}

        {/* AVAILABLE PRACTICALS */}
        <section id="available-practicals" className="dashboard-card">

          <h2>Available Practicals</h2>

          {practicals.map((item) => (
            <div
              className="practical-item"
              key={item._id}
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
            </div>
          ))}

          {!practicals.length && (
            <p>
              No practicals assigned yet. Please contact your Faculty.
            </p>
          )}

        </section>

        {/* SUBMIT PRACTICAL */}
        <section id="submit-practical" className="dashboard-card">

          <h2>Submit Practical</h2>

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
            <label>
              <FileText
                size={17}
                style={{ verticalAlign: "middle", marginRight: 6 }}
              />
              Practical PDF (Maximum 10 MB)
            </label>

            <input
              type="file"
              accept=".pdf,application/pdf"
              onChange={handlePdfChange}
              required
            />

            {pdfFile && (
              <small>
                Selected PDF: {pdfFile.name}
              </small>
            )}

            {/* IMAGE UPLOAD */}
            <label>
              <ImagePlus
                size={17}
                style={{ verticalAlign: "middle", marginRight: 6 }}
              />
              Practical Images (1–5 images)
            </label>

            <input
              type="file"
              accept=".jpg,.jpeg,.png,image/jpeg,image/png"
              multiple
              onChange={handleImageChange}
              required
            />

            <small>
              Allowed formats: JPG, JPEG, PNG.
              Maximum 5 images and 5 MB per image.
            </small>

            {/* SELECTED IMAGES */}
            {imageFiles.length > 0 && (
              <div className="selected-files">

                <p>
                  <strong>
                    Selected Images: {imageFiles.length}/5
                  </strong>
                </p>

                {imageFiles.map((file, index) => (
                  <p key={`${file.name}-${index}`}>
                    {index + 1}. {file.name} —{" "}
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                ))}

              </div>
            )}

            {/* SUBMIT BUTTON */}
            <button
              type="submit"
              disabled={loading || !practicals.length}
            >
              {loading
                ? "Uploading..."
                : "Submit Practical"}
            </button>

          </form>

        </section>

        {/* MY SUBMISSION STATUS */}
        <section id="submission-status" className="dashboard-card">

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

          {submissions.map((item) => {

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
                className="practical-item"
                key={item._id}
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

        </section>

      </main>

    </div>
  );
};

export default StudentDashboard;
