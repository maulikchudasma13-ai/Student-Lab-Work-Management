
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Clock,
  ClipboardList,
  CheckCircle2,
  Trophy,
  Play,
  Send,
  FileSpreadsheet,
  FileText,
  Award,
} from "lucide-react";

import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";

import api from "../api/axios";
import { generateMcqCertificate } from "../utils/generateMcqCertificate";
import { useAuth } from "../context/AuthContext";
import DashboardHeader from "../components/DashboardHeader";
import HeroBanner from "../components/HeroBanner";
import heroStudentImg from "../assets/backgrounds/hero-student.webp";

// ==========================================
// FORMAT TIMER
// ==========================================
const formatTime = (seconds) => {
  const minutes = Math.floor(seconds / 60);
  const remaining = seconds % 60;

  return `${String(minutes).padStart(2, "0")}:${String(
    remaining
  ).padStart(2, "0")}`;
};

// ==========================================
// CONVERT ANSWERS TO API FORMAT
// ==========================================
const convertAnswersToArray = (answerMap) => {
  return Object.entries(answerMap).map(
    ([questionId, selectedOption]) => ({
      questionId,
      selectedOption,
    })
  );
};

// ==========================================
// RESTORE ANSWERS FROM BACKEND
// ==========================================
const restoreAnswers = (savedAnswers = []) => {
  const restored = {};

  savedAnswers.forEach((answer) => {
    const questionId =
      answer.questionId?._id || answer.questionId;

    if (
      questionId &&
      Number.isInteger(answer.selectedOption)
    ) {
      restored[questionId.toString()] =
        answer.selectedOption;
    }
  });

  return restored;
};

// ==========================================
// RESULT HELPERS
// ==========================================
const normalizeAttemptStatus = (status) =>
  String(status || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

const isCompletedAttempt = (attempt) =>
  ["submitted", "auto_submitted"].includes(
    normalizeAttemptStatus(attempt?.status)
  );

const getAttemptTitle = (attempt) =>
  attempt?.quizTitle || attempt?.quizId?.title || "MCQ Test";

// ==========================================
// STUDENT QUIZZES COMPONENT
// ==========================================
const StudentQuizzes = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();

  // DATA
  const [quizzes, setQuizzes] = useState([]);
  const [history, setHistory] = useState([]);

  // ACTIVE QUIZ
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [remainingSeconds, setRemainingSeconds] = useState(0);

  // RESULT
  const [result, setResult] = useState(null);

  // LOADING
  const [loading, setLoading] = useState(false);
  const [starting, setStarting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // MESSAGES
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saveStatus, setSaveStatus] = useState("");

  // REFS
  const submitLock = useRef(false);
  const answersRef = useRef({});
  const saveQueue = useRef(Promise.resolve());

  // Only completed attempts can be exported or certified.
  const completedHistory = history.filter(isCompletedAttempt);

  // ==========================================
  // DOWNLOAD STUDENT RESULTS AS PDF
  // ==========================================
  const downloadResultsPDF = (records = completedHistory) => {
    const exportRecords = (records || []).filter(isCompletedAttempt);

    if (exportRecords.length === 0) {
      window.alert("No submitted MCQ results are available to download.");
      return;
    }

    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("MY MCQ TEST RESULTS", pageWidth / 2, 16, { align: "center" });

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Student: ${user?.name || "Student"}`, 14, 25);
    doc.text(
      `Enrollment No: ${user?.enrollmentNo || user?.enrollmentNumber || user?.rollNo || user?.rollNumber || "N/A"}`,
      14,
      31
    );
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 37);

    autoTable(doc, {
      startY: 43,
      head: [["MCQ Test", "Score", "Total Marks", "Percentage", "Status", "Submitted At"]],
      body: exportRecords.map((attempt) => [
        getAttemptTitle(attempt),
        String(attempt.score ?? 0),
        String(attempt.totalMarks ?? 0),
        `${attempt.percentage ?? 0}%`,
        normalizeAttemptStatus(attempt.status).replace(/_/g, " "),
        attempt.submittedAt
          ? new Date(attempt.submittedAt).toLocaleString()
          : "N/A",
      ]),
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [23, 43, 77] },
      margin: { left: 14, right: 14 },
    });

    const safeName = String(user?.name || "Student").replace(/[^a-z0-9]/gi, "_");
    doc.save(`${safeName}_MCQ_Results.pdf`);
  };

  // ==========================================
  // DOWNLOAD STUDENT RESULTS AS EXCEL
  // ==========================================
  const downloadResultsExcel = (records = completedHistory) => {
    const exportRecords = (records || []).filter(isCompletedAttempt);

    if (exportRecords.length === 0) {
      window.alert("No submitted MCQ results are available to download.");
      return;
    }

    const rows = exportRecords.map((attempt) => ({
      Student: user?.name || "Student",
      EnrollmentNo:
        user?.enrollmentNo ||
        user?.enrollmentNumber ||
        user?.rollNo ||
        user?.rollNumber ||
        "N/A",
      MCQTest: getAttemptTitle(attempt),
      Score: attempt.score ?? 0,
      TotalMarks: attempt.totalMarks ?? 0,
      Percentage: attempt.percentage ?? 0,
      Status: normalizeAttemptStatus(attempt.status).replace(/_/g, " "),
      SubmittedAt: attempt.submittedAt
        ? new Date(attempt.submittedAt).toLocaleString()
        : "N/A",
    }));

    const worksheet = XLSX.utils.json_to_sheet(rows);
    worksheet["!cols"] = [
      { wch: 22 },
      { wch: 18 },
      { wch: 32 },
      { wch: 10 },
      { wch: 12 },
      { wch: 13 },
      { wch: 18 },
      { wch: 24 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "My MCQ Results");

    const safeName = String(user?.name || "Student").replace(/[^a-z0-9]/gi, "_");
    XLSX.writeFile(workbook, `${safeName}_MCQ_Results.xlsx`);
  };

  // ==========================================
  // DOWNLOAD CERTIFICATE FOR ONE COMPLETED TEST
  // ==========================================
  const downloadCertificate = (attempt) => {
    if (!isCompletedAttempt(attempt)) {
      window.alert("Certificate is available after the test is submitted.");
      return;
    }

    generateMcqCertificate({
      ...attempt,
      studentName: attempt.studentName || user?.name || "Student",
      enrollmentNo:
        attempt.enrollmentNo ||
        user?.enrollmentNo ||
        user?.enrollmentNumber ||
        user?.rollNo ||
        user?.rollNumber ||
        "",
      quizTitle: getAttemptTitle(attempt),
      attemptId: attempt.attemptId || attempt._id,
      status: normalizeAttemptStatus(attempt.status),
      submittedAt: attempt.submittedAt || new Date().toISOString(),
    });
  };

  // ==========================================
  // LOAD PUBLISHED QUIZZES AND HISTORY
  // ==========================================
  const loadData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [quizRes, historyRes] = await Promise.all([
        api.get("/quizzes"),
        api.get("/quizzes/history"),
      ]);

      setQuizzes(quizRes.data.quizzes || []);
      setHistory(historyRes.data.attempts || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load MCQ tests"
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // ==========================================
  // START OR RESUME QUIZ
  // ==========================================
  const startQuiz = async (quizId) => {
    const selectedQuiz = quizzes.find(
      (quiz) => quiz._id === quizId
    );

    const isResume = Boolean(
      selectedQuiz?.hasActiveAttempt
    );

    const confirmed = window.confirm(
      isResume
        ? "You have an unfinished test. Do you want to resume it?"
        : "Are you ready to start this test? The timer will begin immediately."
    );

    if (!confirmed) return;

    try {
      setStarting(true);
      setError("");
      setMessage("");
      setResult(null);
      setSaveStatus("");

      const response = await api.post(
        `/quizzes/${quizId}/start`
      );

      const data = response.data;

      const deadline = new Date(
        data.deadlineAt
      ).getTime();

      if (!Number.isFinite(deadline)) {
        throw new Error(
          "Invalid test deadline received"
        );
      }

      // Restore saved answers from backend
      const restored = restoreAnswers(
        data.savedAnswers || []
      );

      answersRef.current = restored;
      setAnswers(restored);

      // Set active quiz
      setActiveQuiz({
        ...data.quiz,
        attemptId: data.attemptId,
        deadlineAt: data.deadlineAt,
      });

      // Timer uses original server deadline
      setRemainingSeconds(
        Math.max(
          0,
          Math.ceil((deadline - Date.now()) / 1000)
        )
      );

      setMessage(
        data.resumed
          ? "Your previous test has been resumed successfully."
          : "Your MCQ test has started successfully."
      );

      setSaveStatus(
        data.resumed ? "Previous answers restored" : ""
      );
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to start or resume test."
      );

      await loadData();
    } finally {
      setStarting(false);
    }
  };

  // ==========================================
  // SERVER AUTO-SAVE
  // ==========================================
  const saveProgress = useCallback(
    (attemptId, currentAnswers) => {
      const finalAnswers = convertAnswersToArray(
        currentAnswers
      );

      setSaveStatus("Saving...");

      // Queue requests to prevent older answers
      // from overwriting newer answers
      saveQueue.current = saveQueue.current
        .catch(() => {})
        .then(() =>
          api.patch(
            `/quizzes/attempts/${attemptId}/progress`,
            {
              answers: finalAnswers,
            }
          )
        )
        .then(() => {
          setSaveStatus("All answers saved");
        })
        .catch((err) => {
          setSaveStatus("Save failed");

          setError(
            err.response?.data?.message ||
              "Unable to save your answers. Please check your connection."
          );
        });

      return saveQueue.current;
    },
    []
  );

  // ==========================================
  // SELECT ANSWER AND AUTO-SAVE
  // ==========================================
  const selectAnswer = (questionId, optionIndex) => {
    if (
      submitting ||
      remainingSeconds <= 0 ||
      !activeQuiz
    ) {
      return;
    }

    // Update ref immediately
    const updatedAnswers = {
      ...answersRef.current,
      [questionId]: optionIndex,
    };

    answersRef.current = updatedAnswers;
    setAnswers(updatedAnswers);

    // Save latest answers to backend
    saveProgress(
      activeQuiz.attemptId,
      updatedAnswers
    );
  };

  // ==========================================
  // SUBMIT QUIZ - SERVER SIDE
  // ==========================================
  const submitQuiz = useCallback(
    async (automatic = false) => {
      if (!activeQuiz || submitLock.current) {
        return;
      }

      submitLock.current = true;
      setSubmitting(true);
      setError("");

      try {
        // Wait for pending auto-save requests
        await saveQueue.current.catch(() => {});

        // Always submit latest answer state
        const finalAnswers = convertAnswersToArray(
          answersRef.current
        );

        const response = await api.post(
          `/quizzes/attempts/${activeQuiz.attemptId}/submit`,
          {
            answers: finalAnswers,
          }
        );

        setResult({
          ...response.data.result,
          quizTitle: activeQuiz.title,
          automatic,
        });

        setActiveQuiz(null);

        answersRef.current = {};
        setAnswers({});

        setRemainingSeconds(0);
        setSaveStatus("");

        setMessage(
          automatic
            ? "Time finished. Your test was submitted automatically."
            : "Your MCQ test was submitted successfully!"
        );

        await loadData();
      } catch (err) {
        setError(
          err.response?.data?.message ||
            "Unable to submit test"
        );
      } finally {
        submitLock.current = false;
        setSubmitting(false);
      }
    },
    [activeQuiz, loadData]
  );

  // ==========================================
  // COUNTDOWN TIMER
  // ==========================================
  useEffect(() => {
    if (!activeQuiz) return;

    const updateTimer = () => {
      const deadline = new Date(
        activeQuiz.deadlineAt
      ).getTime();

      const remaining = Math.max(
        0,
        Math.ceil((deadline - Date.now()) / 1000)
      );

      setRemainingSeconds(remaining);

      if (remaining <= 0) {
        submitQuiz(true);
      }
    };

    updateTimer();

    const timerId = window.setInterval(
      updateTimer,
      500
    );

    return () => window.clearInterval(timerId);
  }, [activeQuiz, submitQuiz]);

  // ==========================================
  // MANUAL SUBMISSION
  // ==========================================
  const handleManualSubmit = () => {
    const unansweredCount =
      activeQuiz.questions.length -
      Object.keys(answersRef.current).length;

    const confirmMessage =
      unansweredCount > 0
        ? `You have ${unansweredCount} unanswered questions. Submit anyway?`
        : "Are you sure you want to submit your test?";

    if (window.confirm(confirmMessage)) {
      submitQuiz(false);
    }
  };

  // ==========================================
  // BACK TO STUDENT DASHBOARD
  // ==========================================
  const backToDashboard = () => {
    navigate("/student");
  };

  const isTimeLow = remainingSeconds <= 60;

  // ==========================================
  // UI
  // ==========================================
  return (
    <div className="dashboard-page">

      {/* HEADER */}
      <DashboardHeader
        role="student"
        title="Student Lab Management"
        subtitle="Online MCQ Examination"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <HeroBanner
          image={heroStudentImg}
          badge="Timed MCQ Examination Center"
          title="Online MCQ Tests"
          subtitle="Attempt assigned lab assessments with live countdown timers, automatic answer saving, seamless resume, instant grading, exports, and QR certificates."
          actions={
            <button
              type="button"
              className="hero-ghost-btn"
              onClick={backToDashboard}
              disabled={Boolean(activeQuiz)}
            >
              <ArrowLeft size={16} />
              <span>Back to Student Dashboard</span>
            </button>
          }
          metrics={[
            { label: "Available", value: quizzes.length },
            { label: "History", value: history.length },
          ]}
        />

        {/* ERROR */}
        {error && (
          <div className="dashboard-error">
            {error}
          </div>
        )}

        {/* MESSAGE */}
        {message && (
          <div className="dashboard-success">
            {message}
          </div>
        )}

        {/* =====================================
            EXAMINATION RESULT
        ====================================== */}
        {result && (
          <section className="dashboard-card quiz-result-card">

            <div className="quiz-result-icon">
              <Trophy size={42} />
            </div>

            <h2>Test Result</h2>

            <h3>{result.quizTitle}</h3>

            <div className="quiz-score">
              {result.score} / {result.totalMarks}
            </div>

            <h2>{result.percentage}%</h2>

            <p>
              {result.percentage >= 50
                ? "Congratulations! Test completed successfully."
                : "Test submitted. Keep practicing!"}
            </p>

            <p>
              Status: {result.status}
            </p>

            {result.automatic && (
              <small>
                Automatically submitted after time expired.
              </small>
            )}

            <div className="practical-actions">
              <button
                type="button"
                className="view-button"
                onClick={() => downloadResultsPDF([result])}
                disabled={!isCompletedAttempt(result)}
              >
                <FileText size={16} />
                <span>Download Result PDF</span>
              </button>

              <button
                type="button"
                className="view-button"
                onClick={() => downloadResultsExcel([result])}
                disabled={!isCompletedAttempt(result)}
              >
                <FileSpreadsheet size={16} />
                <span>Download Result Excel</span>
              </button>

              <button
                type="button"
                className="view-button"
                onClick={() => downloadCertificate(result)}
                disabled={!isCompletedAttempt(result)}
              >
                <Award size={16} />
                <span>Download Certificate</span>
              </button>
            </div>

            <button
              type="button"
              className="view-button"
              onClick={() => {
                setResult(null);
                setMessage("");
              }}
            >
              View Available Tests
            </button>

          </section>
        )}

        {/* =====================================
            ACTIVE QUIZ
        ====================================== */}
        {activeQuiz && (
          <section className="dashboard-card active-quiz-section">

            <div className="quiz-active-header">

              <div>
                <h2>{activeQuiz.title}</h2>

                <p>{activeQuiz.description}</p>

                <small>
                  Questions: {activeQuiz.questions.length}
                </small>
              </div>

              <div
                className={`quiz-timer ${
                  isTimeLow ? "quiz-timer-warning" : ""
                }`}
              >
                <Clock size={20} />

                <span>
                  {formatTime(remainingSeconds)}
                </span>
              </div>

            </div>

            {/* AUTO SAVE STATUS */}
            {saveStatus && (
              <p>
                <small>
                  {saveStatus === "Saving..." && "Saving your answers..."}
                  {saveStatus === "All answers saved" && "✓ All answers saved"}
                  {saveStatus === "Previous answers restored" && "✓ Previous answers restored"}
                  {saveStatus === "Save failed" && "⚠ Answer save failed"}
                </small>
              </p>
            )}

            {/* PROGRESS */}
            <div className="quiz-progress">
              <div
                className="quiz-progress-bar"
                style={{
                  width: `${
                    activeQuiz.questions.length
                      ? (Object.keys(answers).length /
                          activeQuiz.questions.length) *
                        100
                      : 0
                  }%`,
                }}
              />
            </div>

            <p>
              Answered: {Object.keys(answers).length} /{" "}
              {activeQuiz.questions.length}
            </p>

            {/* QUESTIONS */}
            {activeQuiz.questions.map((question, index) => (
              <div
                className="quiz-question-card"
                key={question._id}
              >
                <h3>
                  Q{index + 1}. {question.questionText}
                </h3>

                <small>
                  Marks: {question.marks}
                </small>

                <div className="student-quiz-options">

                  {question.options.map(
                    (option, optionIndex) => {
                      const isSelected =
                        answers[question._id] === optionIndex;

                      return (
                        <button
                          type="button"
                          key={optionIndex}
                          className={`student-quiz-option ${
                            isSelected ? "selected" : ""
                          }`}
                          aria-pressed={isSelected}
                          disabled={
                            submitting ||
                            remainingSeconds <= 0
                          }
                          onClick={() =>
                            selectAnswer(
                              question._id,
                              optionIndex
                            )
                          }
                        >
                          <span>
                            {String.fromCharCode(
                              65 + optionIndex
                            )}.
                          </span>

                          {option}
                        </button>
                      );
                    }
                  )}

                </div>
              </div>
            ))}

            {/* SUBMIT BUTTON */}
            <button
              type="button"
              className="review-submit-btn quiz-submit-button"
              onClick={handleManualSubmit}
              disabled={
                submitting ||
                remainingSeconds <= 0
              }
            >
              <Send size={17} />

              {submitting
                ? "Submitting..."
                : "Submit Test"}
            </button>

            {submitting && (
              <p>Submitting your answers...</p>
            )}

          </section>
        )}

        {/* =====================================
            AVAILABLE QUIZZES
        ====================================== */}
        {!activeQuiz && !result && (
          <section id="available-tests" className="dashboard-card">

            <div className="section-title-row">

              <h2>
                <ClipboardList size={21} />
                Available Tests
              </h2>

              <button
                type="button"
                className="view-button"
                onClick={loadData}
                disabled={loading}
              >
                Refresh
              </button>

            </div>

            {loading && (
              <p>Loading available tests...</p>
            )}

            {!loading && quizzes.length === 0 && (
              <div className="empty-state">
                <ClipboardList size={28} />
                <p>No published tests available.</p>
              </div>
            )}

            {quizzes.map((quiz) => {
              const attempted = history.some(
                (attempt) =>
                  attempt.quizId?._id === quiz._id ||
                  attempt.quizId === quiz._id
              );

              const inProgress = Boolean(
                quiz.hasActiveAttempt
              );

              return (
                <div
                  className="practical-item"
                  key={quiz._id}
                >

                  <div>
                    <h3>{quiz.title}</h3>

                    <p>{quiz.description}</p>

                    <small>
                      Subject: {quiz.subjectId?.name || "N/A"}
                      {" | "}
                      Faculty: {quiz.facultyId?.name || "N/A"}
                      {" | "}
                      Duration: {quiz.durationMinutes} minutes
                      {" | "}
                      Questions: {quiz.questionCount || "Available after start"}
                    </small>

                    {inProgress && (
                      <p>
                        <span className="status-badge pending">
                          Test In Progress
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="practical-actions">

                    {attempted ? (
                      <span className="status-badge reviewed">
                        Attempted
                      </span>
                    ) : (
                      <button
                        type="button"
                        className="edit-button"
                        disabled={starting}
                        onClick={() =>
                          startQuiz(quiz._id)
                        }
                      >
                        <Play size={16} />

                        {starting
                          ? "Loading..."
                          : inProgress
                            ? "Resume Test"
                            : "Start Test"}
                      </button>
                    )}

                  </div>

                </div>
              );
            })}

          </section>
        )}

        {/* =====================================
            QUIZ HISTORY
        ====================================== */}
        {!activeQuiz && (
          <section className="dashboard-card">

            <div className="section-title-row">
              <h2>
                <CheckCircle2 size={21} />
                My Test History
              </h2>

              <div className="practical-actions">
                <button
                  type="button"
                  className="view-button"
                  onClick={() => downloadResultsPDF()}
                  disabled={completedHistory.length === 0}
                  title="Download all your submitted MCQ results as PDF"
                >
                  <FileText size={16} />
                  <span>PDF</span>
                </button>

                <button
                  type="button"
                  className="view-button"
                  onClick={() => downloadResultsExcel()}
                  disabled={completedHistory.length === 0}
                  title="Download all your submitted MCQ results as Excel"
                >
                  <FileSpreadsheet size={16} />
                  <span>Excel</span>
                </button>
              </div>
            </div>

            {history.length === 0 ? (
              <p className="empty-state">
                No completed tests yet.
              </p>
            ) : (
              history.map((attempt) => (
                <div
                  className="practical-item"
                  key={attempt._id}
                >

                  <div>
                    <h3>
                      {attempt.quizId?.title || "MCQ Test"}
                    </h3>

                    <p>
                      Score: {attempt.score} / {attempt.totalMarks}
                    </p>

                    <small>
                      Percentage: {attempt.percentage ?? "N/A"}%
                      {" | "}
                      Status: {attempt.status}
                      {" | "}
                      Submitted:{" "}
                      {attempt.submittedAt
                        ? new Date(
                            attempt.submittedAt
                          ).toLocaleString()
                        : "N/A"}
                    </small>

                    {isCompletedAttempt(attempt) && (
                      <div className="download-cert-wrapper">
                        <button
                          type="button"
                          className="download-cert-btn"
                          onClick={() => downloadCertificate(attempt)}
                        >
                          <Award size={16} />
                          <span>Download Certificate</span>
                        </button>
                      </div>
                    )}
                  </div>

                </div>
              ))
            )}

          </section>
        )}

      </main>
    </div>
  );
};

export default StudentQuizzes;
