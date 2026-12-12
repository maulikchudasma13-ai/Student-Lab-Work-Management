import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  Clock3,
  GraduationCap,
  LoaderCircle,
  MessageSquareText,
  Send,
  ShieldAlert,
  Star,
  UserCheck,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";

const formatDeadlineDate = (value) => {
  if (!value) return "Not specified";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "Not specified";
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};

const formatDateTime = (value) => {
  if (!value) return "";
  const dt = new Date(value);
  return Number.isNaN(dt.getTime()) ? "" : dt.toLocaleString();
};

/**
 * Direct-access feedback form screen opened from a Student Dashboard notification.
 * Fetches the assigned form dynamically using :feedbackFormId and validates submission server-side.
 */
const StudentFeedbackForm = () => {
  const { feedbackFormId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [formDoc, setFormDoc] = useState(null);
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  const [isExpired, setIsExpired] = useState(false);
  const [mySubmission, setMySubmission] = useState(null);

  const [ratings, setRatings] = useState({});
  const [hoverRatings, setHoverRatings] = useState({});
  const [textAnswers, setTextAnswers] = useState({});
  const [suggestions, setSuggestions] = useState("");

  const loadFeedbackForm = useCallback(async () => {
    if (!feedbackFormId) return;
    try {
      setLoading(true);
      setError("");
      const res = await api.get(`/feedback/student/${feedbackFormId}`);
      const loadedForm = res.data?.feedbackForm || null;
      setFormDoc(loadedForm);
      setAlreadySubmitted(Boolean(res.data?.alreadySubmitted));
      setIsExpired(Boolean(res.data?.isExpired));
      setMySubmission(res.data?.mySubmission || null);
    } catch (err) {
      setFormDoc(null);
      setError(
        err.response?.data?.message ||
          "Unable to open this monthly feedback form."
      );
    } finally {
      setLoading(false);
    }
  }, [feedbackFormId]);

  useEffect(() => {
    loadFeedbackForm();
  }, [loadFeedbackForm]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formDoc || alreadySubmitted || isExpired || submitting) return;

    const answersPayload = [];
    for (const q of formDoc.questions || []) {
      const qId = String(q._id);
      if (q.type === "rating") {
        const selectedRating = Number(ratings[qId] || 0);
        if (q.required && (!selectedRating || selectedRating < 1 || selectedRating > 5)) {
          toast?.error(`Please select a star rating for: "${q.prompt}"`);
          return;
        }
        answersPayload.push({
          questionId: qId,
          rating: selectedRating >= 1 && selectedRating <= 5 ? selectedRating : null,
        });
      } else {
        const textVal = String(textAnswers[qId] || "").trim();
        if (q.required && !textVal) {
          toast?.error(`Please enter an answer for: "${q.prompt}"`);
          return;
        }
        answersPayload.push({
          questionId: qId,
          textAnswer: textVal,
        });
      }
    }

    try {
      setSubmitting(true);
      const res = await api.post(`/feedback/student/${feedbackFormId}/submit`, {
        answers: answersPayload,
        suggestions: suggestions.trim(),
      });

      setAlreadySubmitted(true);
      setMySubmission(res.data?.submission || null);
      toast?.success(
        res.data?.message || "Thank you! Monthly feedback submitted successfully."
      );
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        "Failed to submit feedback. Please check your responses.";
      toast?.error(msg);
      if (err.response?.status === 409) {
        await loadFeedbackForm();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="dashboard-page">
      <DashboardHeader
        role="student"
        title="Student Lab Management"
        subtitle="Monthly Faculty & Subject Feedback"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <div className="section-title-row" style={{ marginBottom: 16 }}>
          <button
            type="button"
            className="cancel-button"
            onClick={() => navigate("/student")}
          >
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to Student Dashboard</span>
          </button>
        </div>

        {loading ? (
          <div className="dashboard-card" style={{ textAlign: "center", padding: "36px 20px" }}>
            <LoaderCircle
              size={28}
              className="working-icon-animation"
              style={{ marginBottom: 10 }}
              aria-hidden="true"
            />
            <p style={{ margin: 0, fontWeight: 600 }}>
              Loading assigned feedback form...
            </p>
          </div>
        ) : error ? (
          <section className="dashboard-card slwm-fb-access-card">
            <div className="slwm-fb-status-banner is-error">
              <ShieldAlert size={24} aria-hidden="true" />
              <div>
                <h3>Feedback Form Unavailable</h3>
                <p>{error}</p>
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <button
                type="button"
                className="view-button"
                onClick={() => navigate("/student")}
              >
                Return to Dashboard
              </button>
            </div>
          </section>
        ) : formDoc ? (
          <div className="slwm-fb-student-wrap">
            {/* FEEDBACK FORM SUMMARY HEADER */}
            <section className="dashboard-card slwm-fb-hero-card">
              <div className="slwm-fb-hero-top">
                <div>
                  <span className="slwm-fb-pill">
                    <MessageSquareText size={14} aria-hidden="true" />
                    <span>Monthly Feedback Form</span>
                  </span>
                  <h2 style={{ marginTop: 10, marginBottom: 6 }}>{formDoc.title}</h2>
                  {formDoc.description && (
                    <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>
                      {formDoc.description}
                    </p>
                  )}
                </div>

                {alreadySubmitted ? (
                  <span className="status-badge reviewed">
                    Feedback Submitted
                  </span>
                ) : isExpired ? (
                  <span className="status-badge deadline">
                    Deadline Passed
                  </span>
                ) : (
                  <span className="status-badge pending">
                    Pending Submission
                  </span>
                )}
              </div>

              <div className="slwm-fb-meta-grid">
                <div className="slwm-fb-meta-item">
                  <UserCheck size={16} aria-hidden="true" />
                  <div>
                    <small>Faculty</small>
                    <strong>{formDoc.faculty?.name || "Assigned Faculty"}</strong>
                  </div>
                </div>

                <div className="slwm-fb-meta-item">
                  <BookOpen size={16} aria-hidden="true" />
                  <div>
                    <small>Subject</small>
                    <strong>
                      {formDoc.subject?.name || "Subject"}
                      {formDoc.subject?.subjectCode
                        ? ` (${formDoc.subject.subjectCode})`
                        : ""}
                    </strong>
                  </div>
                </div>

                <div className="slwm-fb-meta-item">
                  <GraduationCap size={16} aria-hidden="true" />
                  <div>
                    <small>Semester &amp; Month</small>
                    <strong>
                      {formDoc.semester} · {formDoc.month}
                    </strong>
                  </div>
                </div>

                <div className="slwm-fb-meta-item">
                  <CalendarClock size={16} aria-hidden="true" />
                  <div>
                    <small>Submission Deadline</small>
                    <strong>{formatDeadlineDate(formDoc.deadline)}</strong>
                  </div>
                </div>
              </div>
            </section>

            {/* ALREADY SUBMITTED READ-ONLY VIEW */}
            {alreadySubmitted ? (
              <section className="dashboard-card">
                <div className="slwm-fb-status-banner is-success">
                  <CheckCircle2 size={24} aria-hidden="true" />
                  <div>
                    <h3>Feedback Already Submitted</h3>
                    <p>
                      You have already submitted your response for this monthly feedback form
                      {mySubmission?.submittedAt
                        ? ` on ${formatDateTime(mySubmission.submittedAt)}.`
                        : "."}
                      {typeof mySubmission?.overallRating === "number"
                        ? ` Overall Rating: ${mySubmission.overallRating} / 5.`
                        : ""}
                    </p>
                  </div>
                </div>

                {mySubmission?.answers?.length > 0 && (
                  <div className="slwm-fb-submitted-list">
                    {mySubmission.answers.map((ans, index) => (
                      <div key={String(ans.questionId || index)} className="slwm-fb-question-card">
                        <div className="slwm-fb-q-header">
                          <strong>
                            {index + 1}. {ans.prompt}
                          </strong>
                        </div>
                        {ans.type === "rating" ? (
                          <div className="slwm-fb-readonly-stars">
                            {[1, 2, 3, 4, 5].map((starVal) => (
                              <Star
                                key={starVal}
                                size={18}
                                fill={starVal <= (ans.rating || 0) ? "#f59e0b" : "none"}
                                stroke={
                                  starVal <= (ans.rating || 0)
                                    ? "#f59e0b"
                                    : "var(--color-muted)"
                                }
                                aria-hidden="true"
                              />
                            ))}
                            <span>
                              {ans.rating ? `${ans.rating} / 5 Stars` : "Not rated"}
                            </span>
                          </div>
                        ) : (
                          <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                            {ans.textAnswer || "No response entered."}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {mySubmission?.suggestions && (
                  <div className="slwm-fb-question-card" style={{ marginTop: 12 }}>
                    <strong>Your Additional Suggestions</strong>
                    <p style={{ margin: "6px 0 0", fontSize: 14 }}>
                      {mySubmission.suggestions}
                    </p>
                  </div>
                )}
              </section>
            ) : isExpired ? (
              <section className="dashboard-card">
                <div className="slwm-fb-status-banner is-error">
                  <Clock3 size={24} aria-hidden="true" />
                  <div>
                    <h3>Submission Deadline Passed</h3>
                    <p>
                      The deadline ({formatDeadlineDate(formDoc.deadline)}) for this monthly feedback form has passed. Submissions are closed.
                    </p>
                  </div>
                </div>
              </section>
            ) : (
              <form className="dashboard-card dashboard-form" onSubmit={handleSubmit}>
                <h3 style={{ margin: 0 }}>
                  Rate &amp; Share Your Monthly Feedback
                </h3>

                <div className="slwm-fb-questions-stack">
                  {(formDoc.questions || []).map((q, idx) => {
                    const qId = String(q._id);
                    const currentVal = ratings[qId] || 0;
                    const activeHover = hoverRatings[qId] || 0;
                    const displayVal = activeHover || currentVal;

                    return (
                      <div key={qId} className="slwm-fb-question-card">
                        <label className="slwm-fb-q-label">
                          <span>
                            {idx + 1}. {q.prompt}
                          </span>
                          {q.required && (
                            <span style={{ color: "var(--color-danger)" }}> *</span>
                          )}
                        </label>

                        {q.type === "rating" ? (
                          <div className="slwm-fb-stars-row">
                            <div
                              className="slwm-fb-stars-group"
                              role="radiogroup"
                              aria-label={q.prompt}
                            >
                              {[1, 2, 3, 4, 5].map((starVal) => {
                                const filled = starVal <= displayVal;
                                return (
                                  <button
                                    key={starVal}
                                    type="button"
                                    role="radio"
                                    aria-checked={currentVal === starVal}
                                    aria-label={`${starVal} out of 5 stars`}
                                    className={`slwm-fb-star-btn${filled ? " is-active" : ""}`}
                                    onMouseEnter={() =>
                                      setHoverRatings((prev) => ({
                                        ...prev,
                                        [qId]: starVal,
                                      }))
                                    }
                                    onMouseLeave={() =>
                                      setHoverRatings((prev) => ({
                                        ...prev,
                                        [qId]: 0,
                                      }))
                                    }
                                    onClick={() =>
                                      setRatings((prev) => ({
                                        ...prev,
                                        [qId]: starVal,
                                      }))
                                    }
                                  >
                                    <Star
                                      size={22}
                                      fill={filled ? "currentColor" : "none"}
                                      aria-hidden="true"
                                    />
                                  </button>
                                );
                              })}
                            </div>
                            <span className="slwm-fb-rating-readout">
                              {currentVal ? `${currentVal} / 5` : "Select rating"}
                            </span>
                          </div>
                        ) : (
                          <textarea
                            rows={3}
                            placeholder="Write your honest feedback here..."
                            value={textAnswers[qId] || ""}
                            onChange={(e) =>
                              setTextAnswers((prev) => ({
                                ...prev,
                                [qId]: e.target.value,
                              }))
                            }
                            maxLength={1500}
                            required={q.required}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="slwm-fb-suggestions-box">
                  <label htmlFor="fb-suggestions">
                    Additional Suggestions (Optional)
                  </label>
                  <textarea
                    id="fb-suggestions"
                    rows={3}
                    placeholder="Share any suggestions to improve lectures, practical sessions, or course support..."
                    value={suggestions}
                    onChange={(e) => setSuggestions(e.target.value)}
                    maxLength={2000}
                  />
                </div>

                <div className="slwm-fb-form-actions">
                  <button
                    type="submit"
                    className="view-button"
                    disabled={submitting}
                  >
                    {submitting ? (
                      <>
                        <LoaderCircle
                          size={16}
                          className="working-icon-animation"
                          aria-hidden="true"
                        />
                        <span>Submitting Feedback...</span>
                      </>
                    ) : (
                      <>
                        <Send size={16} aria-hidden="true" />
                        <span>Submit Feedback</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : null}
      </main>
    </div>
  );
};

export default StudentFeedbackForm;
