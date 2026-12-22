
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Plus,
  Trash2,
  ClipboardList,
  RefreshCw,
  Send,
  Save,
  Eye,
  X,
  Users,
  FileSpreadsheet,
  FileText,
  Award,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import ExcelJS from "exceljs";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";
import HeroBanner from "../components/HeroBanner";
import heroFacultyImg from "../assets/backgrounds/hero-faculty.webp";
import generateMcqCertificate from "../utils/generateMcqCertificate";

const emptyQuestion = () => ({
  questionText: "",
  options: ["", "", "", ""],
  correctOption: 0,
  marks: 1,
  explanation: "",
});

const FacultyQuizzes = () => {
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const [subjects, setSubjects] = useState([]);
  const [students, setStudents] = useState([]);
  const [quizzes, setQuizzes] = useState([]);

  const [form, setForm] = useState({
    title: "",
    description: "",
    subjectId: "",
    durationMinutes: 30,
    assignedStudents: [],
  });

  const [questions, setQuestions] = useState([
    emptyQuestion(),
  ]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // RESULTS STATE
  const [selectedQuiz, setSelectedQuiz] = useState(null);
  const [quizAttempts, setQuizAttempts] = useState([]);
  const [resultsLoading, setResultsLoading] = useState(false);

  // ==========================================
  // LOAD SUBJECTS, STUDENTS AND QUIZZES
  // ==========================================
  const loadData = async () => {
    try {
      setLoading(true);
      setError("");

      const [subjectRes, studentRes, quizRes] =
        await Promise.all([
          api.get("/subjects"),
          api.get("/users/students"),
          api.get("/quizzes"),
        ]);

      setSubjects(subjectRes.data.subjects || []);
      setStudents(studentRes.data.students || []);
      setQuizzes(quizRes.data.quizzes || []);
    } catch (err) {
      setError(
        err.response?.data?.message ||
          "Unable to load quiz management data"
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  // ==========================================
  // UPDATE QUESTION FIELD
  // ==========================================
  const updateQuestion = (index, field, value) => {
    setQuestions((previous) =>
      previous.map((question, questionIndex) =>
        questionIndex === index
          ? { ...question, [field]: value }
          : question
      )
    );
  };

  // ==========================================
  // UPDATE OPTION
  // ==========================================
  const updateOption = (questionIndex, optionIndex, value) => {
    setQuestions((previous) =>
      previous.map((question, index) => {
        if (index !== questionIndex) return question;

        const updatedOptions = [...question.options];
        updatedOptions[optionIndex] = value;

        return {
          ...question,
          options: updatedOptions,
        };
      })
    );
  };

  // ==========================================
  // ADD QUESTION
  // ==========================================
  const addQuestion = () => {
    setQuestions((previous) => [
      ...previous,
      emptyQuestion(),
    ]);
  };

  // ==========================================
  // REMOVE QUESTION
  // ==========================================
  const removeQuestion = (index) => {
    if (questions.length <= 1) {
      setError("At least one question is required");
      return;
    }

    setQuestions((previous) =>
      previous.filter(
        (_, questionIndex) => questionIndex !== index
      )
    );

    setError("");
  };

  // ==========================================
  // CREATE QUIZ AS DRAFT
  // ==========================================
  const createQuiz = async (e) => {
    e.preventDefault();

    setError("");
    setMessage("");

    if (
      !form.title.trim() ||
      !form.subjectId ||
      form.assignedStudents.length === 0
    ) {
      setError(
        "Please enter quiz title, select subject and assign students"
      );
      return;
    }

    if (
      !Number.isInteger(Number(form.durationMinutes)) ||
      Number(form.durationMinutes) < 1 ||
      Number(form.durationMinutes) > 180
    ) {
      setError("Duration must be between 1 and 180 minutes");
      return;
    }

    for (let index = 0; index < questions.length; index++) {
      const question = questions[index];

      if (!question.questionText.trim()) {
        setError(`Please enter Question ${index + 1}`);
        return;
      }

      if (
        question.options.some((option) => !option.trim())
      ) {
        setError(
          `Please fill all four options for Question ${index + 1}`
        );
        return;
      }

      if (
        !Number.isInteger(Number(question.marks)) ||
        Number(question.marks) < 1
      ) {
        setError(
          `Question ${index + 1}: Marks must be at least 1`
        );
        return;
      }
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      subjectId: form.subjectId,
      durationMinutes: Number(form.durationMinutes),
      assignedStudents: form.assignedStudents,

      questions: questions.map((question) => ({
        questionText: question.questionText.trim(),
        options: question.options.map((option) =>
          option.trim()
        ),
        correctOption: Number(question.correctOption),
        marks: Number(question.marks),
        explanation: String(question.explanation || "").trim(),
      })),

      status: "draft",
    };

    try {
      setSaving(true);

      await api.post("/quizzes", payload);

      const okMsg = "Quiz created successfully as Draft!";
      setMessage(okMsg);
      toast?.success(okMsg);

      setForm({
        title: "",
        description: "",
        subjectId: "",
        durationMinutes: 30,
        assignedStudents: [],
      });

      setQuestions([emptyQuestion()]);

      await loadData();
    } catch (err) {
      const errMsg = err.response?.data?.message || "Failed to create quiz";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  // ==========================================
  // PUBLISH OR CLOSE QUIZ
  // ==========================================
  const updateStatus = async (quizId, status) => {
    const confirmMessage =
      status === "published"
        ? "Publish this quiz? Assigned students will be able to take the test."
        : "Close this quiz? Students will no longer be able to start it.";

    if (!window.confirm(confirmMessage)) return;

    try {
      setError("");
      setMessage("");

      await api.patch(`/quizzes/${quizId}/status`, {
        status,
      });

      const okMsg = `Quiz ${status} successfully!`;
      setMessage(okMsg);
      toast?.success(okMsg);

      await loadData();
    } catch (err) {
      const errMsg =
        err.response?.data?.message || "Unable to update quiz status";
      setError(errMsg);
      toast?.error(errMsg);
    }
  };

  // ==========================================
  // VIEW STUDENT RESULTS
  // ==========================================
  const viewResults = async (quiz) => {
    try {
      setError("");
      setMessage("");
      setResultsLoading(true);

      setSelectedQuiz(quiz);
      setQuizAttempts([]);

      const response = await api.get(
        `/quizzes/${quiz._id}/results`
      );

      setQuizAttempts(response.data.attempts || []);
    } catch (err) {
      setSelectedQuiz(null);

      setError(
        err.response?.data?.message ||
          "Unable to load quiz results"
      );
    } finally {
      setResultsLoading(false);
    }
  };

  // ==========================================
  // CLOSE RESULT TABLE
  // ==========================================
  const closeResults = () => {
    setSelectedQuiz(null);
    setQuizAttempts([]);
    setError("");
  };

  // ==========================================
  // FORMAT DATE AND TIME
  // ==========================================
  const formatDateTime = (date) => {
    if (!date) return "Not submitted";

    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "N/A";
    }

    return parsedDate.toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  // ==========================================
  // EXPORT QUIZ RESULTS AS PDF
  // ==========================================
  const safeFileName = (value) =>
    String(value || "MCQ_Results")
      .trim()
      .replace(/[^a-z0-9-_]+/gi, "_")
      .replace(/^_+|_+$/g, "") || "MCQ_Results";

  const getAttemptStatusLabel = (status) => {
    const normalized = String(status || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    if (normalized === "auto_submitted") return "Auto Submitted";
    if (normalized === "in_progress") return "In Progress";
    if (normalized === "submitted") return "Submitted";
    return status || "Unknown";
  };

  const getAttemptPercentage = (attempt) => {
    if (attempt.percentage !== null && attempt.percentage !== undefined) {
      return Number(attempt.percentage);
    }

    const score = Number(attempt.score || 0);
    const total = Number(attempt.totalMarks || 0);
    return total > 0 ? Math.round((score / total) * 100) : 0;
  };

  const exportResultsPDF = () => {
    if (!selectedQuiz || quizAttempts.length === 0) return;

    const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
    const pageWidth = doc.internal.pageSize.getWidth();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("MCQ TEST RESULTS", 14, 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(10);
    doc.text(`Test: ${selectedQuiz.title || "MCQ Test"}`, 14, 23);
    doc.text(`Faculty: ${user?.name || "Faculty"}`, 14, 29);
    doc.text(`Generated: ${new Date().toLocaleString("en-IN")}`, pageWidth - 14, 16, {
      align: "right",
    });

    const rows = quizAttempts.map((attempt) => [
      attempt.studentId?.name || "Student Deleted",
      attempt.studentId?.enrollmentNumber || "N/A",
      attempt.score ?? "—",
      attempt.totalMarks ?? "—",
      `${getAttemptPercentage(attempt)}%`,
      formatDateTime(attempt.startedAt),
      formatDateTime(attempt.submittedAt),
      attempt.timeTakenFormatted || attempt.elapsedFormatted || "—",
      getAttemptStatusLabel(attempt.status),
    ]);

    autoTable(doc, {
      startY: 35,
      head: [[
        "Student Name",
        "Enrollment No.",
        "Score",
        "Total",
        "Percentage",
        "Start Time",
        "Submit Time",
        "Time Taken",
        "Status",
      ]],
      body: rows,
      theme: "grid",
      styles: { fontSize: 8, cellPadding: 2, overflow: "linebreak" },
      headStyles: { fillColor: [23, 43, 77] },
      margin: { left: 14, right: 14 },
    });

    doc.save(`${safeFileName(selectedQuiz.title)}_MCQ_Results.pdf`);
  };

  // ==========================================
  // EXPORT QUIZ RESULTS AS EXCEL
  // ==========================================
  const exportResultsExcel = async () => {
  if (!selectedQuiz || quizAttempts.length === 0) return;

  const rows = quizAttempts.map((attempt) => ({
    "Student Name": attempt.studentId?.name || "Student Deleted",
    Email: attempt.studentId?.email || "",
    "Enrollment No.": attempt.studentId?.enrollmentNumber || "N/A",
    "Quiz Title": selectedQuiz.title || "MCQ Test",
    Score: attempt.score ?? "",
    "Total Marks": attempt.totalMarks ?? "",
    Percentage: getAttemptPercentage(attempt),
    "Start Time": attempt.startedAt
      ? new Date(attempt.startedAt).toLocaleString("en-IN")
      : "",
    "Submit Time": attempt.submittedAt
      ? new Date(attempt.submittedAt).toLocaleString("en-IN")
      : "",
    "Time Taken": attempt.timeTakenFormatted || attempt.elapsedFormatted || "",
    Status: getAttemptStatusLabel(attempt.status),
  }));

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("MCQ Results");

  worksheet.columns = Object.keys(rows[0]).map((header) => ({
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
  link.download = `${safeFileName(selectedQuiz.title)}_MCQ_Results.xlsx`;
  link.click();
  URL.revokeObjectURL(url);
};
  // ==========================================
  // DOWNLOAD INDIVIDUAL STUDENT CERTIFICATE
  // ==========================================
  const downloadStudentCertificate = async (attempt) => {
    const normalizedStatus = String(attempt.status || "")
      .toLowerCase()
      .replace(/[\s-]+/g, "_");

    if (!["submitted", "auto_submitted"].includes(normalizedStatus)) {
      setError("Certificate is available only after the test is submitted.");
      return;
    }

    try {
      await generateMcqCertificate({
        ...attempt,
        attemptId: attempt._id,
        studentName: attempt.studentId?.name || "Student",
        enrollmentNo: attempt.studentId?.enrollmentNumber || "N/A",
        quizTitle: selectedQuiz?.title || "MCQ Assessment",
        status: normalizedStatus,
        submittedAt: attempt.submittedAt,
      });
    } catch (err) {
      setError("Failed to generate certificate: " + (err.message || "Unknown error"));
    }
  };

  // ==========================================
  // CALCULATE TOTAL QUESTION MARKS
  // ==========================================
  const totalMarks = questions.reduce(
    (total, question) =>
      total + Number(question.marks || 0),
    0
  );

  // ==========================================
  // RENDER
  // ==========================================
  return (
    <div className="dashboard-page">

      {/* HEADER */}
      <DashboardHeader
        role="faculty"
        title="Student Lab Management"
        subtitle="Faculty Quiz Management"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <HeroBanner
          image={heroFacultyImg}
          badge="Online MCQ Examination Suite"
          title="Online MCQ Test Management"
          subtitle="Author structured 4-option MCQ assessments, assign student cohorts, publish tests, analyze scores, export PDF/Excel reports, and issue certificates."
          actions={
            <button
              type="button"
              className="hero-ghost-btn"
              onClick={() => navigate("/faculty")}
            >
              <ArrowLeft size={16} />
              <span>Back to Faculty Dashboard</span>
            </button>
          }
          metrics={[
            { label: "Total Quizzes", value: quizzes.length },
            { label: "Students", value: students.length },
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

        {/* ====================================
            CREATE QUIZ
        ==================================== */}
        <section className="dashboard-card">

          <h2>
            <Plus size={20} />
            Create New MCQ Test
          </h2>

          <form
            onSubmit={createQuiz}
            className="dashboard-form"
          >

            <label>Quiz Title</label>

            <input
              type="text"
              placeholder="Example: DBMS Unit 1 MCQ Test"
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
              placeholder="Enter test instructions or description"
              value={form.description}
              onChange={(e) =>
                setForm({
                  ...form,
                  description: e.target.value,
                })
              }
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

            <label>Test Duration (Minutes)</label>

            <input
              type="number"
              min="1"
              max="180"
              value={form.durationMinutes}
              onChange={(e) =>
                setForm({
                  ...form,
                  durationMinutes: e.target.value,
                })
              }
              required
            />

            <label>
              Assign Students (Hold Ctrl to select multiple)
            </label>

            <select
              className="student-multiselect"
              multiple
              size={5}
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
              Selected Students: {form.assignedStudents.length}
            </small>

            {/* QUESTIONS */}
            <div className="quiz-question-section">

              <div className="section-title-row">
                <h2>MCQ Questions</h2>

                <span className="status-live-label">
                  Questions: {questions.length}
                </span>
              </div>

              {questions.map((question, questionIndex) => (
                <div
                  className="quiz-question-card"
                  key={questionIndex}
                >

                  <div className="section-title-row">
                    <h3>Question {questionIndex + 1}</h3>

                    <button
                      type="button"
                      className="danger-button"
                      onClick={() =>
                        removeQuestion(questionIndex)
                      }
                      disabled={questions.length === 1}
                    >
                      <Trash2 size={15} />
                      Remove
                    </button>
                  </div>

                  <label>Question Text</label>

                  <textarea
                    placeholder="Enter your MCQ question"
                    value={question.questionText}
                    onChange={(e) =>
                      updateQuestion(
                        questionIndex,
                        "questionText",
                        e.target.value
                      )
                    }
                    required
                  />

                  <label>Four Options</label>

                  {question.options.map((option, optionIndex) => (
                    <div
                      className="quiz-option-field"
                      key={optionIndex}
                    >
                      <span>Option {optionIndex + 1}</span>

                      <input
                        type="text"
                        placeholder={`Enter option ${optionIndex + 1}`}
                        value={option}
                        onChange={(e) =>
                          updateOption(
                            questionIndex,
                            optionIndex,
                            e.target.value
                          )
                        }
                        required
                      />
                    </div>
                  ))}

                  <label>Correct Answer</label>

                  <select
                    value={question.correctOption}
                    onChange={(e) =>
                      updateQuestion(
                        questionIndex,
                        "correctOption",
                        Number(e.target.value)
                      )
                    }
                  >
                    {question.options.map((option, index) => (
                      <option
                        key={index}
                        value={index}
                      >
                        Option {index + 1}
                        {option.trim() ? ` - ${option}` : ""}
                      </option>
                    ))}
                  </select>

                  <label>Question Marks</label>

                  <input
                    type="number"
                    min="1"
                    value={question.marks}
                    onChange={(e) =>
                      updateQuestion(
                        questionIndex,
                        "marks",
                        e.target.value
                      )
                    }
                    required
                  />

                  <label>Answer Explanation (Optional · Shown after submission)</label>

                  <textarea
                    placeholder="Briefly explain why the correct option is right (optional)"
                    value={question.explanation || ""}
                    maxLength={500}
                    onChange={(e) =>
                      updateQuestion(
                        questionIndex,
                        "explanation",
                        e.target.value
                      )
                    }
                  />

                </div>
              ))}

              <div className="quiz-add-question-row">
                <button
                  type="button"
                  className="view-button"
                  onClick={addQuestion}
                >
                  <Plus size={17} aria-hidden="true" />
                  <span>Add Another Question</span>
                </button>

                <div className="quiz-total-marks">
                  Total Questions: {questions.length}
                  {" | "}
                  Total Marks: {totalMarks}
                </div>
              </div>

            </div>

            <button
              type="submit"
              disabled={
                saving ||
                !subjects.length ||
                !students.length
              }
            >
              {saving ? (
                "Saving..."
              ) : (
                <>
                  <Save size={17} aria-hidden="true" />
                  <span>Save Quiz as Draft</span>
                </>
              )}
            </button>

          </form>
        </section>

        {/* ====================================
            MY MCQ TESTS
        ==================================== */}
        <section className="dashboard-card">

          <div className="section-title-row">
            <h2>
              <ClipboardList size={21} aria-hidden="true" />
              <span>My MCQ Tests</span>
            </h2>

            <button
              type="button"
              className="view-button"
              onClick={loadData}
              disabled={loading}
            >
              <RefreshCw
                size={15}
                className={loading ? "working-icon-animation" : ""}
                aria-hidden="true"
              />
              <span>{loading ? "Refreshing..." : "Refresh"}</span>
            </button>
          </div>

          {loading && (
            <p>Loading quizzes...</p>
          )}

          {!loading && quizzes.length === 0 && (
            <p className="empty-state">
              No MCQ tests created yet.
            </p>
          )}

          {quizzes.map((quiz) => (
            <div
              className="practical-item"
              key={quiz._id}
            >

              <div>
                <div className="quiz-card-title-row">
                  <h3>{quiz.title}</h3>
                  <span
                    className={`status-badge ${
                      quiz.status === "published"
                        ? "reviewed"
                        : quiz.status === "closed"
                          ? "danger-badge"
                          : "pending"
                    }`}
                  >
                    {quiz.status}
                  </span>
                </div>

                <p>
                  Subject: {quiz.subjectId?.name || "N/A"}
                </p>

                <small>
                  Duration: {quiz.durationMinutes} minutes
                  {" | "}
                  Questions: {quiz.questionCount ?? "?"}
                  {" | "}
                  Assigned Students: {quiz.assignedStudents?.length || 0}
                </small>
              </div>

              <div className="practical-actions quiz-test-actions">
                {/* VIEW RESULTS */}
                <button
                  type="button"
                  className="view-button"
                  onClick={() => viewResults(quiz)}
                  disabled={resultsLoading}
                >
                  <Eye size={15} aria-hidden="true" />
                  <span>View Results</span>
                </button>

                {quiz.status === "draft" && (
                  <button
                    type="button"
                    className="edit-button"
                    onClick={() =>
                      updateStatus(quiz._id, "published")
                    }
                  >
                    <Send size={15} aria-hidden="true" />
                    <span>Publish Test</span>
                  </button>
                )}

                {quiz.status === "published" && (
                  <button
                    type="button"
                    className="danger-button"
                    onClick={() =>
                      updateStatus(quiz._id, "closed")
                    }
                  >
                    <X size={15} aria-hidden="true" />
                    <span>Close Test</span>
                  </button>
                )}

              </div>
            </div>
          ))}

        </section>

        {/* ====================================
            STUDENT-WISE RESULTS TABLE
        ==================================== */}
        {selectedQuiz && (
          <section className="dashboard-card">

            <div className="section-title-row">

              <div>
                <h2>
                  <Users size={21} />
                  Quiz Results
                </h2>

                <p>
                  Test: <strong>{selectedQuiz.title}</strong>
                </p>

                <small>
                  Total Attempts: {quizAttempts.length}
                </small>
              </div>

              <button
                type="button"
                className="danger-button"
                onClick={closeResults}
              >
                <X size={16} />
                Close Results
              </button>

            </div>

            {resultsLoading && (
              <p>Loading student results...</p>
            )}

            {!resultsLoading && quizAttempts.length === 0 && (
              <div className="empty-state">
                <ClipboardList size={30} />
                <p>No students have attempted this test yet.</p>
              </div>
            )}

            {!resultsLoading && quizAttempts.length > 0 && (
              <>
                <div className="practical-actions" style={{ margin: "16px 0", flexWrap: "wrap" }}>
                  <button
                    type="button"
                    className="view-button"
                    onClick={exportResultsPDF}
                  >
                    <FileText size={16} />
                    Download Results PDF
                  </button>

                  <button
                    type="button"
                    className="view-button"
                    onClick={exportResultsExcel}
                  >
                    <FileSpreadsheet size={16} />
                    Download Results Excel
                  </button>
                </div>

                <div className="table-scroll table-scroll-wide">

                <table>
                  <thead>
                    <tr>
                      <th style={{ minWidth: "160px" }}>Student Name</th>
                      <th style={{ minWidth: "125px" }}>Enrollment No.</th>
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

                        <td>
                          {attempt.score ?? "—"}
                        </td>

                        <td>
                          {attempt.totalMarks ?? "—"}
                        </td>

                        <td>
                          {attempt.percentage !== null &&
                          attempt.percentage !== undefined
                            ? `${attempt.percentage}%`
                            : "—"}
                        </td>

                        <td>
                          {formatDateTime(attempt.startedAt)}
                        </td>

                        <td>
                          {formatDateTime(attempt.submittedAt)}
                        </td>

                        <td>
                          <span className="quiz-time-value">
                            {attempt.timeTakenFormatted ||
                              attempt.elapsedFormatted ||
                              "—"}
                          </span>
                        </td>

                        <td>
                          <span
                            className={`status-badge ${
                              ["submitted", "auto_submitted"].includes(
                                String(attempt.status || "").toLowerCase().replace(/[\s-]+/g, "_")
                              )
                                ? "reviewed"
                                : "pending"
                            }`}
                          >
                            {getAttemptStatusLabel(attempt.status)}
                          </span>
                        </td>

                        <td>
                          {["submitted", "auto_submitted"].includes(
                            String(attempt.status || "").toLowerCase().replace(/[\s-]+/g, "_")
                          ) ? (
                            <button
                              type="button"
                              className="certificate-btn"
                              onClick={() => downloadStudentCertificate(attempt)}
                            >
                              <Award size={15} />
                              <span>Certificate</span>
                            </button>
                          ) : (
                            <button type="button" className="view-button" disabled>
                              Not Submitted
                            </button>
                          )}
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>

                </div>
              </>
            )}

            <div className="section-title-row quiz-results-footer">
              <small>
                Result and time details are calculated by the server.
              </small>

              <button
                type="button"
                className="view-button"
                onClick={() => viewResults(selectedQuiz)}
                disabled={resultsLoading}
              >
                <RefreshCw
                  size={15}
                  className={resultsLoading ? "working-icon-animation" : ""}
                  aria-hidden="true"
                />
                <span>{resultsLoading ? "Refreshing..." : "Refresh Results"}</span>
              </button>
            </div>

          </section>
        )}

      </main>
    </div>
  );
};

export default FacultyQuizzes;
