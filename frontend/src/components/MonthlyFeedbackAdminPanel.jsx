import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Eye,
  MessageSquareText,
  Plus,
  RefreshCw,
  Send,
  Star,
  Trash2,
  Users,
  X,
} from "lucide-react";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { MotionModal } from "./MotionPrimitives";

const DEFAULT_QUESTIONS = [
  {
    prompt: "Teaching clarity and conceptual explanation of practical topics",
    type: "rating",
    required: true,
  },
  {
    prompt: "Hands-on laboratory guidance and troubleshooting support",
    type: "rating",
    required: true,
  },
  {
    prompt: "Quality of lab assignments, study materials, and timely evaluation",
    type: "rating",
    required: true,
  },
  {
    prompt: "What topics, lab exercises, or teaching methods should be improved?",
    type: "text",
    required: false,
  },
];

const formatMonthPickerLabel = (ymValue) => {
  if (!ymValue || !/^\d{4}-\d{2}$/.test(ymValue)) return ymValue || "";
  const [year, month] = ymValue.split("-").map(Number);
  const dt = new Date(Date.UTC(year, month - 1, 1));
  return dt.toLocaleDateString("en-US", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
};

const getDefaultMonthInput = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
};

const getDefaultDeadlineInput = () => {
  const dt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, "0");
  const d = String(dt.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const formatDisplayDate = (val) => {
  if (!val) return "-";
  const dt = new Date(val);
  return Number.isNaN(dt.getTime())
    ? "-"
    : dt.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
};

/**
 * Admin-only panel inside AdminDashboard to create, assign, publish, and review
 * Monthly Faculty & Subject Feedback Forms.
 */
const MonthlyFeedbackAdminPanel = ({
  subjects = [],
  faculty = [],
  students = [],
}) => {
  const toast = useToast();

  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("Monthly Faculty & Lab Feedback");
  const [subjectId, setSubjectId] = useState("");
  const [facultyId, setFacultyId] = useState("");
  const [monthValue, setMonthValue] = useState(getDefaultMonthInput);
  const [semester, setSemester] = useState("");
  const [deadlineDate, setDeadlineDate] = useState(getDefaultDeadlineInput);
  const [description, setDescription] = useState(
    "Share your honest evaluation on teaching quality, lab sessions, and learning support for this month."
  );
  const [questions, setQuestions] = useState(() =>
    DEFAULT_QUESTIONS.map((q) => ({ ...q }))
  );
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");

  const [responsesModalOpen, setResponsesModalOpen] = useState(false);
  const [responsesLoading, setResponsesLoading] = useState(false);
  const [activeResponsesData, setActiveResponsesData] = useState(null);

  const loadForms = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/feedback/forms");
      setForms(res.data?.feedbackForms || []);
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to load feedback forms.");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadForms();
  }, [loadForms]);

  const filteredStudents = useMemo(() => {
    const query = studentSearch.trim().toLowerCase();
    return students.filter((st) => {
      if (!query) return true;
      return (
        st.name?.toLowerCase().includes(query) ||
        st.enrollmentNumber?.toLowerCase().includes(query) ||
        st.department?.toLowerCase().includes(query)
      );
    });
  }, [students, studentSearch]);

  const handleSubjectChange = (nextSubjectId) => {
    setSubjectId(nextSubjectId);
    const matched = subjects.find((s) => String(s._id) === String(nextSubjectId));
    if (matched) {
      const subjectFacultyId =
        matched.facultyId?._id || matched.facultyId || "";
      if (subjectFacultyId) {
        setFacultyId(String(subjectFacultyId));
      }
      if (matched.semester) {
        setSemester(`Semester ${matched.semester}`);
      }
    }
  };

  const toggleStudent = (studentId) => {
    setSelectedStudents((prev) =>
      prev.includes(studentId)
        ? prev.filter((id) => id !== studentId)
        : [...prev, studentId]
    );
  };

  const selectAllVisibleStudents = () => {
    const visibleIds = filteredStudents.map((st) => st._id);
    setSelectedStudents((prev) => Array.from(new Set([...prev, ...visibleIds])));
  };

  const clearStudents = () => setSelectedStudents([]);

  const updateQuestion = (idx, patch) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );
  };

  const addQuestion = () => {
    setQuestions((prev) => [
      ...prev,
      { prompt: "", type: "rating", required: true },
    ]);
  };

  const removeQuestion = (idx) => {
    setQuestions((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleCreateForm = async (publishNow = true) => {
    if (!title.trim() || !subjectId || !facultyId || !monthValue || !deadlineDate) {
      toast?.error("Please fill title, subject, faculty, month, and deadline.");
      return;
    }

    if (publishNow && selectedStudents.length === 0) {
      toast?.error("Select at least one student before publishing feedback.");
      return;
    }

    const cleanQuestions = questions
      .map((q) => ({
        prompt: String(q.prompt || "").trim(),
        type: q.type === "text" ? "text" : "rating",
        required: q.required !== false,
      }))
      .filter((q) => q.prompt);

    if (cleanQuestions.length === 0) {
      toast?.error("Please include at least one valid feedback question.");
      return;
    }

    const formattedMonth = formatMonthPickerLabel(monthValue);
    const deadlineIso = new Date(`${deadlineDate}T23:59:59`).toISOString();

    try {
      setSaving(true);
      const res = await api.post("/feedback/forms", {
        title: title.trim(),
        description: description.trim(),
        subjectId,
        facultyId,
        month: formattedMonth,
        semester: semester.trim() || "Current Semester",
        deadline: deadlineIso,
        assignedStudents: selectedStudents,
        questions: cleanQuestions,
        isPublished: publishNow,
      });

      toast?.success(
        res.data?.message ||
          (publishNow
            ? "Monthly feedback published and student notifications sent!"
            : "Feedback draft saved.")
      );
      setSelectedStudents([]);
      await loadForms();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to save monthly feedback form.");
    } finally {
      setSaving(false);
    }
  };

  const handlePublishExisting = async (form) => {
    try {
      setSaving(true);
      const res = await api.patch(`/feedback/forms/${form._id}/publish`, {
        isPublished: true,
      });
      toast?.success(res.data?.message || "Feedback form published!");
      await loadForms();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to publish feedback form.");
    } finally {
      setSaving(false);
    }
  };

  const handleOpenResponses = async (form) => {
    try {
      setResponsesModalOpen(true);
      setResponsesLoading(true);
      setActiveResponsesData(null);
      const res = await api.get(`/feedback/forms/${form._id}/responses`);
      setActiveResponsesData(res.data);
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to load responses.");
      setResponsesModalOpen(false);
    } finally {
      setResponsesLoading(false);
    }
  };

  const handleDeleteForm = async (form) => {
    if (
      !window.confirm(
        `Delete "${form.title}" (${form.month}) along with all student responses and related notifications?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      await api.delete(`/feedback/forms/${form._id}`);
      toast?.success("Monthly feedback form deleted.");
      await loadForms();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to delete feedback form.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section id="monthly-feedback" className="dashboard-card">
      <div className="section-title-row">
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MessageSquareText
              size={20}
              className="section-title-icon"
              aria-hidden="true"
            />
            <span>Monthly Student Feedback Management ({forms.length})</span>
          </h2>
          <small style={{ color: "var(--color-muted)" }}>
            Publish monthly faculty &amp; subject feedback forms directly to selected students&apos; existing notification bell. Unassigned students do not receive notifications or access.
          </small>
        </div>

        <button
          type="button"
          className="view-button"
          onClick={loadForms}
          disabled={loading}
        >
          <RefreshCw
            size={14}
            className={loading ? "working-icon-animation" : ""}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      <div className="slwm-syllabus-workspace-grid">
        {/* LEFT COLUMN: CREATE & PUBLISH FEEDBACK FORM */}
        <form
          className="dashboard-form slwm-inline-subcard slwm-syllabus-form-card"
          onSubmit={(e) => {
            e.preventDefault();
            handleCreateForm(true);
          }}
        >
          <h3 style={{ margin: "0 0 4px" }}>Create Monthly Feedback Form</h3>

          <div className="slwm-field-group">
            <label htmlFor="fb-form-title">Feedback Title *</label>
            <input
              id="fb-form-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Monthly Faculty & Lab Feedback"
              required
            />
          </div>

          <div className="slwm-form-two-col">
            <div className="slwm-field-group">
              <label htmlFor="fb-form-subject">Subject *</label>
              <select
                id="fb-form-subject"
                value={subjectId}
                onChange={(e) => handleSubjectChange(e.target.value)}
                required
              >
                <option value="">Select Subject</option>
                {subjects.map((sub) => (
                  <option key={sub._id} value={sub._id}>
                    {sub.subjectCode ? `[${sub.subjectCode}] ` : ""}
                    {sub.name} (Sem {sub.semester})
                  </option>
                ))}
              </select>
            </div>

            <div className="slwm-field-group">
              <label htmlFor="fb-form-faculty">Faculty *</label>
              <select
                id="fb-form-faculty"
                value={facultyId}
                onChange={(e) => setFacultyId(e.target.value)}
                required
              >
                <option value="">Select Faculty</option>
                {faculty.map((fac) => (
                  <option key={fac._id} value={fac._id}>
                    {fac.name} {fac.department ? `(${fac.department})` : ""}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="slwm-form-two-col">
            <div className="slwm-field-group">
              <label htmlFor="fb-form-month">
                <span>Month &amp; Year *</span>
                <small style={{ color: "var(--color-primary)", fontWeight: 700 }}>
                  ({formatMonthPickerLabel(monthValue)})
                </small>
              </label>
              <input
                id="fb-form-month"
                type="month"
                value={monthValue}
                onChange={(e) => setMonthValue(e.target.value)}
                required
              />
            </div>

            <div className="slwm-field-group">
              <label htmlFor="fb-form-semester">Semester *</label>
              <input
                id="fb-form-semester"
                type="text"
                value={semester}
                onChange={(e) => setSemester(e.target.value)}
                placeholder="e.g., Semester 1"
                required
              />
            </div>
          </div>

          <div className="slwm-field-group">
            <label htmlFor="fb-form-deadline">Submission Deadline *</label>
            <input
              id="fb-form-deadline"
              type="date"
              value={deadlineDate}
              onChange={(e) => setDeadlineDate(e.target.value)}
              required
            />
          </div>

          <div className="slwm-field-group">
            <label htmlFor="fb-form-description">Description</label>
            <textarea
              id="fb-form-description"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Instructions for students completing this feedback form..."
            />
          </div>

          <div className="slwm-fb-questions-builder">
            <div className="slwm-student-picker-head">
              <label style={{ margin: 0 }}>
                Feedback Questions ({questions.length})
              </label>
              <button
                type="button"
                className="cancel-button"
                style={{ minHeight: 30, padding: "4px 10px", fontSize: 12 }}
                onClick={addQuestion}
              >
                <Plus size={13} aria-hidden="true" />
                <span>Add Question</span>
              </button>
            </div>

            <div className="slwm-fb-question-list">
              {questions.map((q, idx) => (
                <div key={`fb-q-${idx}`} className="slwm-fb-question-item">
                  <input
                    type="text"
                    value={q.prompt}
                    placeholder={`Question ${idx + 1}`}
                    onChange={(e) =>
                      updateQuestion(idx, { prompt: e.target.value })
                    }
                    aria-label={`Feedback question ${idx + 1}`}
                  />
                  <div className="slwm-fb-question-controls">
                    <select
                      value={q.type}
                      onChange={(e) =>
                        updateQuestion(idx, { type: e.target.value })
                      }
                      aria-label={`Question ${idx + 1} type`}
                    >
                      <option value="rating">1–5 Star Rating</option>
                      <option value="text">Text Answer</option>
                    </select>
                    <label className="slwm-fb-req-check">
                      <input
                        type="checkbox"
                        checked={q.required !== false}
                        onChange={(e) =>
                          updateQuestion(idx, { required: e.target.checked })
                        }
                      />
                      <span>Required</span>
                    </label>
                    <button
                      type="button"
                      className="danger-button slwm-fb-remove-q-btn"
                      disabled={questions.length <= 1}
                      onClick={() => removeQuestion(idx)}
                      aria-label={`Remove question ${idx + 1}`}
                      title="Remove question"
                    >
                      <Trash2 size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="slwm-field-group">
            <div className="slwm-student-picker-head">
              <label style={{ margin: 0 }}>
                Select Students to Notify ({selectedStudents.length} selected)
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ minHeight: 28, padding: "2px 8px", fontSize: 11.5 }}
                  onClick={selectAllVisibleStudents}
                >
                  Select Visible
                </button>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ minHeight: 28, padding: "2px 8px", fontSize: 11.5 }}
                  onClick={clearStudents}
                >
                  Clear
                </button>
              </div>
            </div>

            <input
              type="search"
              placeholder="Filter students by name, enrollment, or department..."
              value={studentSearch}
              onChange={(e) => setStudentSearch(e.target.value)}
            />

            <div className="student-checkbox-list" data-lenis-prevent style={{ maxHeight: 155 }}>
              {filteredStudents.length === 0 ? (
                <small style={{ color: "var(--color-muted)" }}>
                  No students match your filter.
                </small>
              ) : (
                filteredStudents.map((st) => {
                  const checked = selectedStudents.includes(st._id);
                  return (
                    <label key={st._id} className="student-checkbox-item">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStudent(st._id)}
                      />
                      <span>
                        {st.name}
                        {st.enrollmentNumber ? ` (${st.enrollmentNumber})` : ""}
                        {st.department ? ` · ${st.department}` : ""}
                      </span>
                    </label>
                  );
                })
              )}
            </div>
          </div>

          <div className="slwm-fb-submit-row">
            <button
              type="submit"
              className="view-button"
              disabled={saving}
            >
              <Send size={15} aria-hidden="true" />
              <span>{saving ? "Publishing..." : "Publish & Notify Students"}</span>
            </button>
            <button
              type="button"
              className="cancel-button"
              disabled={saving}
              onClick={() => handleCreateForm(false)}
            >
              <span>Save Draft</span>
            </button>
          </div>
        </form>

        {/* RIGHT COLUMN: PUBLISHED FEEDBACK FORMS & STATS */}
        <div className="slwm-syllabus-manager-pane slwm-inline-subcard">
          <h3 style={{ margin: "0 0 4px" }}>
            Published &amp; Draft Feedback Forms ({forms.length})
          </h3>

          {forms.length === 0 ? (
            <div className="empty-state">
              No monthly feedback forms created yet. Create and publish one on the left to notify assigned students directly.
            </div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th style={{ minWidth: 190 }}>Feedback Form</th>
                    <th style={{ minWidth: 165 }}>Subject &amp; Faculty</th>
                    <th style={{ minWidth: 120 }}>Deadline</th>
                    <th style={{ minWidth: 120 }}>Responses</th>
                    <th style={{ minWidth: 195 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {forms.map((form) => {
                    const assignedTotal = (form.assignedStudents || []).length;
                    return (
                      <tr key={form._id}>
                        <td>
                          <strong>{form.title}</strong>
                          <br />
                          <small style={{ color: "var(--color-muted)" }}>
                            {form.month} · {form.semester}
                          </small>
                          <div style={{ marginTop: 4 }}>
                            <span
                              className={`status-badge ${
                                form.isPublished ? "reviewed" : "pending"
                              }`}
                            >
                              {form.isPublished ? "Published" : "Draft"}
                            </span>
                          </div>
                        </td>
                        <td>
                          <strong>
                            {form.subjectId?.name || "Subject"}
                            {form.subjectId?.subjectCode
                              ? ` (${form.subjectId.subjectCode})`
                              : ""}
                          </strong>
                          <br />
                          <small style={{ color: "var(--color-muted)" }}>
                            Faculty: {form.facultyId?.name || "Unknown"}
                          </small>
                        </td>
                        <td>
                          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                            <CalendarClock size={14} aria-hidden="true" />
                            <span>{formatDisplayDate(form.deadline)}</span>
                          </span>
                        </td>
                        <td>
                          <strong>
                            {form.responseCount || 0} / {assignedTotal}
                          </strong>
                          <br />
                          <small style={{ color: "var(--color-muted)" }}>
                            {form.averageOverallRating
                              ? `Avg: ${form.averageOverallRating} / 5`
                              : "No ratings yet"}
                          </small>
                        </td>
                        <td>
                          <div className="admin-actions">
                            <button
                              type="button"
                              className="view-button"
                              onClick={() => handleOpenResponses(form)}
                            >
                              <Eye size={14} aria-hidden="true" />
                              <span>Responses</span>
                            </button>
                            {!form.isPublished && (
                              <button
                                type="button"
                                className="edit-button"
                                disabled={saving}
                                onClick={() => handlePublishExisting(form)}
                              >
                                <Send size={14} aria-hidden="true" />
                                <span>Publish</span>
                              </button>
                            )}
                            <button
                              type="button"
                              className="danger-button"
                              disabled={saving}
                              onClick={() => handleDeleteForm(form)}
                            >
                              <Trash2 size={14} aria-hidden="true" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* ADMIN FEEDBACK RESPONSES MODAL */}
      <MotionModal
        open={responsesModalOpen}
        onClose={() => setResponsesModalOpen(false)}
        ariaLabel="Monthly Feedback Responses"
      >
        <div className="admin-modal-header">
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <BarChart3 size={20} aria-hidden="true" />
            <span>
              {activeResponsesData?.feedbackForm?.title || "Feedback Responses"}
            </span>
          </h2>
          <button
            type="button"
            className="modal-close"
            onClick={() => setResponsesModalOpen(false)}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {responsesLoading ? (
          <p style={{ padding: "16px 0" }}>Loading student responses...</p>
        ) : activeResponsesData ? (
          <div className="slwm-fb-responses-modal">
            <div className="slwm-learning-mini-grid">
              <div className="slwm-learning-stat-pill">
                <small>Assigned Students</small>
                <strong>
                  <Users size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {activeResponsesData.summary?.assignedCount ?? 0}
                </strong>
              </div>
              <div className="slwm-learning-stat-pill">
                <small>Submitted</small>
                <strong>
                  <CheckCircle2 size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {activeResponsesData.summary?.responseCount ?? 0}
                </strong>
              </div>
              <div className="slwm-learning-stat-pill">
                <small>Average Overall Rating</small>
                <strong>
                  <Star size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {activeResponsesData.summary?.averageOverallRating
                    ? `${activeResponsesData.summary.averageOverallRating} / 5`
                    : "N/A"}
                </strong>
              </div>
            </div>

            {activeResponsesData.questionAnalytics?.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h4 style={{ marginBottom: 8 }}>Question Breakdown</h4>
                <div className="slwm-fb-analytics-list">
                  {activeResponsesData.questionAnalytics.map((qa) => (
                    <div key={qa._id} className="slwm-fb-analytics-row">
                      <span>{qa.prompt}</span>
                      <strong>
                        {qa.type === "rating"
                          ? qa.averageRating
                            ? `${qa.averageRating} / 5 (${qa.ratingCount})`
                            : "No ratings"
                          : "Open Text"}
                      </strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              <h4 style={{ marginBottom: 8 }}>
                Submitted Student Feedback ({activeResponsesData.responses?.length || 0})
              </h4>
              {!activeResponsesData.responses?.length ? (
                <p className="empty-state">No students have submitted feedback yet.</p>
              ) : (
                <div className="slwm-fb-resp-list" data-lenis-prevent>
                  {activeResponsesData.responses.map((resp) => (
                    <div key={resp._id} className="slwm-fb-resp-card">
                      <div className="slwm-fb-resp-head">
                        <strong>
                          {resp.studentId?.name || "Student"}{" "}
                          {resp.studentId?.enrollmentNumber
                            ? `(${resp.studentId.enrollmentNumber})`
                            : ""}
                        </strong>
                        <span>
                          {resp.overallRating
                            ? `⭐ ${resp.overallRating} / 5`
                            : "Text Feedback"}
                        </span>
                      </div>
                      <small style={{ color: "var(--color-muted)" }}>
                        Submitted:{" "}
                        {new Date(resp.submittedAt).toLocaleString()}
                      </small>
                      {resp.answers
                        ?.filter((a) => a.type === "text" && a.textAnswer)
                        .map((a, idx) => (
                          <p key={idx} style={{ margin: "6px 0 0", fontSize: 13 }}>
                            <strong>{a.prompt}:</strong> {a.textAnswer}
                          </p>
                        ))}
                      {resp.suggestions && (
                        <p style={{ margin: "6px 0 0", fontSize: 13 }}>
                          <strong>Suggestions:</strong> {resp.suggestions}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : null}

        <div className="admin-modal-actions">
          <button
            type="button"
            className="cancel-button"
            onClick={() => setResponsesModalOpen(false)}
          >
            Close
          </button>
        </div>
      </MotionModal>
    </section>
  );
};

export default MonthlyFeedbackAdminPanel;
