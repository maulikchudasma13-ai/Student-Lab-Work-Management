import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Download,
  Eye,
  MessageSquareText,
  RefreshCw,
  Star,
  Users,
  X,
} from "lucide-react";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { MotionModal } from "./MotionPrimitives";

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

const exportFacultyFeedbackPdf = (payload) => {
  if (!payload?.feedbackForm) return;
  const form = payload.feedbackForm;
  const summary = payload.summary || {};
  const questionAnalytics = payload.questionAnalytics || [];
  const responses = payload.responses || [];

  const doc = new jsPDF();
  doc.setFontSize(16);
  doc.text("Monthly Student Feedback Report", 14, 18);

  doc.setFontSize(11);
  doc.text(`Form: ${form.title || "Monthly Feedback"}`, 14, 27);
  doc.text(
    `Subject: ${form.subjectId?.name || "-"} ${
      form.subjectId?.subjectCode ? `(${form.subjectId.subjectCode})` : ""
    }`,
    14,
    34
  );
  doc.text(
    `Faculty: ${form.facultyId?.name || "-"} | Month: ${form.month || "-"} | Semester: ${
      form.semester || "-"
    }`,
    14,
    41
  );
  doc.text(
    `Assigned: ${summary.assignedCount ?? 0} | Submitted: ${
      summary.responseCount ?? 0
    } | Overall Rating: ${
      summary.averageOverallRating ? `${summary.averageOverallRating} / 5` : "N/A"
    }`,
    14,
    48
  );

  let nextY = 56;
  if (questionAnalytics.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [["Question", "Type", "Average Rating", "Rated Count"]],
      body: questionAnalytics.map((qa, i) => [
        `${i + 1}. ${qa.prompt}`,
        qa.type === "rating" ? "Star Rating (1-5)" : "Open Text",
        qa.averageRating ? `${qa.averageRating} / 5` : "-",
        String(qa.ratingCount || 0),
      ]),
      styles: { fontSize: 9 },
      headStyles: { fillColor: [37, 99, 235] },
    });
    nextY = (doc.lastAutoTable?.finalY || nextY) + 10;
  }

  const commentsRows = [];
  responses.forEach((resp, idx) => {
    const studentName = resp.studentId?.name || resp.respondentLabel || `Student #${idx + 1}`;
    const label = resp.studentId?.enrollmentNumber
      ? `${studentName} (${resp.studentId.enrollmentNumber})`
      : studentName;
    const textEntries = (resp.answers || [])
      .filter((a) => a.type === "text" && a.textAnswer)
      .map((a) => `${a.prompt}: ${a.textAnswer}`);
    if (resp.suggestions) {
      textEntries.push(`Suggestions: ${resp.suggestions}`);
    }
    commentsRows.push([
      label,
      resp.overallRating ? `${resp.overallRating} / 5` : "-",
      textEntries.join("\n") || "Ratings submitted (no written comment)",
      formatDisplayDate(resp.submittedAt),
    ]);
  });

  if (commentsRows.length > 0) {
    autoTable(doc, {
      startY: nextY,
      head: [["Student", "Rating", "Written Feedback & Suggestions", "Date"]],
      body: commentsRows,
      styles: { fontSize: 8.5, cellPadding: 3 },
      headStyles: { fillColor: [13, 148, 136] },
    });
  }

  const safeTitle = String(form.title || "feedback-report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
  doc.save(`${safeTitle || "feedback-report"}.pdf`);
};

/**
 * Faculty-only section showing anonymized Monthly Student Feedback summaries,
 * question-by-question star averages, written comments, and PDF export.
 */
const FacultyFeedbackResultsPanel = () => {
  const toast = useToast();

  const [forms, setForms] = useState([]);
  const [loading, setLoading] = useState(false);
  const [detailLoadingId, setDetailLoadingId] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [detailData, setDetailData] = useState(null);

  const loadFacultyFeedback = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/feedback/faculty/forms");
      setForms(res.data?.feedbackForms || []);
    } catch (err) {
      toast?.error(
        err.response?.data?.message || "Failed to load monthly feedback results."
      );
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadFacultyFeedback();
  }, [loadFacultyFeedback]);

  const overviewStats = useMemo(() => {
    const totalForms = forms.length;
    const totalResponses = forms.reduce(
      (sum, f) => sum + (Number(f.responseCount) || 0),
      0
    );
    const ratedForms = forms.filter(
      (f) => typeof f.averageOverallRating === "number"
    );
    const avgRating =
      ratedForms.length > 0
        ? Number(
            (
              ratedForms.reduce((sum, f) => sum + f.averageOverallRating, 0) /
              ratedForms.length
            ).toFixed(2)
          )
        : null;
    return { totalForms, totalResponses, avgRating };
  }, [forms]);

  const fetchFormAnalytics = async (formId) => {
    const res = await api.get(`/feedback/faculty/forms/${formId}/responses`);
    return res.data;
  };

  const handleOpenResults = async (form) => {
    try {
      setModalOpen(true);
      setDetailLoadingId(form._id);
      setDetailData(null);
      const data = await fetchFormAnalytics(form._id);
      setDetailData(data);
    } catch (err) {
      toast?.error(
        err.response?.data?.message || "Unable to load feedback breakdown."
      );
      setModalOpen(false);
    } finally {
      setDetailLoadingId("");
    }
  };

  const handleDownloadPdf = async (form) => {
    try {
      setDetailLoadingId(form._id);
      const data = await fetchFormAnalytics(form._id);
      exportFacultyFeedbackPdf(data);
      toast?.success("Feedback report PDF downloaded.");
    } catch (err) {
      toast?.error(
        err.response?.data?.message || "Unable to export feedback PDF report."
      );
    } finally {
      setDetailLoadingId("");
    }
  };

  return (
    <section
      id="faculty-feedback-results"
      className="dashboard-card"
      style={{ marginTop: "20px" }}
    >
      <div className="section-title-row">
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <MessageSquareText
              size={20}
              className="section-title-icon"
              aria-hidden="true"
            />
            <span>Monthly Student Feedback Results ({forms.length})</span>
          </h2>
          <small style={{ color: "var(--color-muted)" }}>
            Review student star ratings, question-by-question averages, and suggestions for your assigned subjects.
          </small>
        </div>

        <button
          type="button"
          className="view-button"
          onClick={loadFacultyFeedback}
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

      {/* FACULTY FEEDBACK SUMMARY TILES */}
      <div className="slwm-learning-mini-grid" style={{ marginBottom: 16 }}>
        <div className="slwm-learning-stat-pill">
          <small>Published Feedback Forms</small>
          <strong>{overviewStats.totalForms}</strong>
        </div>
        <div className="slwm-learning-stat-pill">
          <small>Total Student Responses</small>
          <strong>{overviewStats.totalResponses}</strong>
        </div>
        <div className="slwm-learning-stat-pill">
          <small>Overall Average Rating</small>
          <strong style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Star size={15} fill="#f59e0b" stroke="#f59e0b" aria-hidden="true" />
            <span>
              {overviewStats.avgRating ? `${overviewStats.avgRating} / 5` : "No ratings yet"}
            </span>
          </strong>
        </div>
      </div>

      {forms.length === 0 ? (
        <p className="empty-state">
          No published monthly student feedback forms have been assigned for your subjects yet.
        </p>
      ) : (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th style={{ minWidth: 200 }}>Feedback Title</th>
                <th style={{ minWidth: 160 }}>Subject</th>
                <th style={{ minWidth: 115 }}>Month &amp; Sem</th>
                <th style={{ minWidth: 115 }}>Deadline</th>
                <th style={{ minWidth: 120 }}>Responses</th>
                <th style={{ minWidth: 120 }}>Avg Rating</th>
                <th style={{ minWidth: 210 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {forms.map((form) => {
                const assignedTotal = Number(form.assignedCount) || 0;
                const submittedCount = Number(form.responseCount) || 0;
                const ratePct =
                  assignedTotal > 0
                    ? Math.round((submittedCount / assignedTotal) * 100)
                    : 0;
                const isBusy = detailLoadingId === form._id;

                return (
                  <tr key={form._id}>
                    <td>
                      <strong>{form.title}</strong>
                      {form.description && (
                        <>
                          <br />
                          <small style={{ color: "var(--color-muted)" }}>
                            {form.description.slice(0, 72)}
                            {form.description.length > 72 ? "..." : ""}
                          </small>
                        </>
                      )}
                    </td>
                    <td>
                      <strong>{form.subjectId?.name || "Subject"}</strong>
                      {form.subjectId?.subjectCode && (
                        <>
                          <br />
                          <small style={{ color: "var(--color-muted)" }}>
                            {form.subjectId.subjectCode}
                          </small>
                        </>
                      )}
                    </td>
                    <td>
                      <strong>{form.month}</strong>
                      <br />
                      <small style={{ color: "var(--color-muted)" }}>
                        {form.semester}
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
                        {submittedCount} / {assignedTotal}
                      </strong>
                      <br />
                      <small style={{ color: "var(--color-muted)" }}>
                        {ratePct}% completed
                      </small>
                    </td>
                    <td>
                      {typeof form.averageOverallRating === "number" ? (
                        <span className="status-badge reviewed">
                          ★ {form.averageOverallRating} / 5
                        </span>
                      ) : (
                        <span className="status-badge pending">Pending</span>
                      )}
                    </td>
                    <td>
                      <div className="admin-actions">
                        <button
                          type="button"
                          className="view-button"
                          disabled={isBusy}
                          onClick={() => handleOpenResults(form)}
                        >
                          <Eye size={14} aria-hidden="true" />
                          <span>View Results</span>
                        </button>
                        <button
                          type="button"
                          className="download-button"
                          disabled={isBusy}
                          onClick={() => handleDownloadPdf(form)}
                        >
                          <Download size={14} aria-hidden="true" />
                          <span>PDF</span>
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

      {/* DETAILED FACULTY FEEDBACK RESULTS MODAL */}
      <MotionModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        ariaLabel="Monthly Student Feedback Results"
      >
        <div className="admin-modal-header">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BarChart3 size={20} aria-hidden="true" />
              <span>
                {detailData?.feedbackForm?.title || "Feedback Results"}
              </span>
            </h2>
            {detailData?.feedbackForm && (
              <p>
                {detailData.feedbackForm.subjectId?.name || "Subject"}{" "}
                {detailData.feedbackForm.subjectId?.subjectCode
                  ? `(${detailData.feedbackForm.subjectId.subjectCode})`
                  : ""}{" "}
                · {detailData.feedbackForm.month} ·{" "}
                {detailData.feedbackForm.semester}
              </p>
            )}
          </div>
          <button
            type="button"
            className="modal-close"
            onClick={() => setModalOpen(false)}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        {detailLoadingId && !detailData ? (
          <p style={{ padding: "18px 0" }}>Loading feedback breakdown...</p>
        ) : detailData ? (
          <div className="slwm-fb-responses-modal">
            <div className="slwm-learning-mini-grid">
              <div className="slwm-learning-stat-pill">
                <small>Assigned Students</small>
                <strong>
                  <Users size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {detailData.summary?.assignedCount ?? 0}
                </strong>
              </div>
              <div className="slwm-learning-stat-pill">
                <small>Responses Submitted</small>
                <strong>
                  <CheckCircle2 size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {detailData.summary?.responseCount ?? 0}
                </strong>
              </div>
              <div className="slwm-learning-stat-pill">
                <small>Average Score</small>
                <strong>
                  <Star size={15} style={{ marginRight: 6 }} aria-hidden="true" />
                  {detailData.summary?.averageOverallRating
                    ? `${detailData.summary.averageOverallRating} / 5`
                    : "N/A"}
                </strong>
              </div>
            </div>

            {detailData.questionAnalytics?.length > 0 && (
              <div style={{ marginTop: 14 }}>
                <h4 style={{ marginBottom: 8 }}>Question Rating Averages</h4>
                <div className="slwm-fb-analytics-list">
                  {detailData.questionAnalytics.map((qa, idx) => {
                    const avg = Number(qa.averageRating) || 0;
                    const pct = Math.min(100, Math.round((avg / 5) * 100));
                    return (
                      <div key={qa._id} className="slwm-fb-faculty-q-card">
                        <div className="slwm-fb-analytics-row" style={{ border: 0, padding: 0, background: "transparent" }}>
                          <span>
                            <strong>{idx + 1}.</strong> {qa.prompt}
                          </span>
                          <strong>
                            {qa.type === "rating"
                              ? qa.averageRating
                                ? `${qa.averageRating} / 5 (${qa.ratingCount})`
                                : "No ratings"
                              : "Open Text"}
                          </strong>
                        </div>
                        {qa.type === "rating" && (
                          <div className="slwm-fb-rating-bar-track">
                            <div
                              className="slwm-fb-rating-bar-fill"
                              style={{ transform: `scaleX(${Math.max(0, Math.min(100, pct)) / 100})` }}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div style={{ marginTop: 16 }}>
              <h4 style={{ marginBottom: 8 }}>
                Student Feedback Responses ({detailData.responses?.length || 0})
              </h4>
              {!detailData.responses?.length ? (
                <p className="empty-state">
                  No students have submitted responses for this feedback form yet.
                </p>
              ) : (
                <div className="slwm-fb-resp-list" data-lenis-prevent>
                  {detailData.responses.map((resp, idx) => (
                    <div key={resp._id || idx} className="slwm-fb-resp-card">
                      <div className="slwm-fb-resp-head">
                        <strong>
                          {resp.studentId?.name ||
                            resp.respondentLabel ||
                            `Student #${idx + 1}`}
                          {resp.studentId?.enrollmentNumber
                            ? ` (${resp.studentId.enrollmentNumber})`
                            : ""}
                          {resp.studentId?.department
                            ? ` · ${resp.studentId.department}`
                            : ""}
                        </strong>
                        <span>
                          {resp.overallRating
                            ? `★ ${resp.overallRating} / 5`
                            : "Text Feedback"}
                        </span>
                      </div>
                      <small style={{ color: "var(--color-muted)" }}>
                        Submitted:{" "}
                        {resp.submittedAt
                          ? new Date(resp.submittedAt).toLocaleString()
                          : "-"}
                      </small>
                      {resp.answers
                        ?.filter((a) => a.type === "text" && a.textAnswer)
                        .map((a, aIdx) => (
                          <p key={aIdx} style={{ margin: "6px 0 0", fontSize: 13 }}>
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
          {detailData?.feedbackForm && (
            <button
              type="button"
              className="download-button"
              onClick={() => exportFacultyFeedbackPdf(detailData)}
            >
              <Download size={15} aria-hidden="true" />
              <span>Download PDF Report</span>
            </button>
          )}
          <button
            type="button"
            className="cancel-button"
            onClick={() => setModalOpen(false)}
          >
            Close
          </button>
        </div>
      </MotionModal>
    </section>
  );
};

export default FacultyFeedbackResultsPanel;
