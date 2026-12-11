import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Clock3,
  FileText,
  GraduationCap,
  LoaderCircle,
  Lock,
  Play,
  RefreshCw,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import DashboardHeader from "../components/DashboardHeader";
import PdfLearningReader from "../components/PdfLearningReader";
import { formatHMS, formatReadableDuration } from "../utils/learningTime";

const STATUS_LABELS = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  locked: "Locked",
};

const StudentLearning = () => {
  const { syllabusId } = useParams();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const toast = useToast();

  const [syllabi, setSyllabi] = useState([]);
  const [activeSyllabus, setActiveSyllabus] = useState(null);
  const [selectedModuleId, setSelectedModuleId] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState("");
  const [readerState, setReaderState] = useState(null);

  const loadSyllabiAndTarget = useCallback(
    async (preferredSyllabusId = syllabusId, keepSelectedModule = false) => {
      try {
        setLoading(true);
        setError("");

        const listRes = await api.get("/learning/syllabi");
        const loadedList = listRes.data?.syllabi || [];
        setSyllabi(loadedList);

        if (loadedList.length === 0) {
          setActiveSyllabus(null);
          setSelectedModuleId("");
          return;
        }

        const resolvedId =
          (preferredSyllabusId &&
            loadedList.some((s) => String(s._id) === String(preferredSyllabusId)) &&
            preferredSyllabusId) ||
          loadedList[0]._id;

        const detailRes = await api.get(`/learning/syllabi/${resolvedId}`);
        const detail = detailRes.data?.syllabus;
        setActiveSyllabus(detail);

        setSelectedModuleId((prevModId) => {
          if (
            keepSelectedModule &&
            prevModId &&
            detail?.modules?.some((m) => String(m._id) === String(prevModId))
          ) {
            return prevModId;
          }
          return (
            detail?.summary?.firstUnlockedModuleId ||
            detail?.modules?.[0]?._id ||
            ""
          );
        });
      } catch (err) {
        setError(
          err.response?.data?.message || "Failed to load syllabus learning workspace."
        );
      } finally {
        setLoading(false);
      }
    },
    [syllabusId]
  );

  useEffect(() => {
    loadSyllabiAndTarget(syllabusId, false);
  }, [syllabusId, loadSyllabiAndTarget]);

  const selectedModule =
    activeSyllabus?.modules?.find(
      (m) => String(m._id) === String(selectedModuleId)
    ) ||
    activeSyllabus?.modules?.[0] ||
    null;

  const handleSelectSyllabus = (nextId) => {
    navigate(`/student/learning/${nextId}`);
  };

  const handleStartModule = async (mod) => {
    if (!activeSyllabus || !mod || mod.isLocked || actionLoading) return;
    try {
      setActionLoading(true);
      setError("");
      const res = await api.post(
        `/learning/syllabi/${activeSyllabus._id}/modules/${mod._id}/start`
      );
      if (res.data?.syllabus) {
        setActiveSyllabus(res.data.syllabus);
      }
      toast?.success(`Started "${mod.title}". You can now open module PDFs.`);
    } catch (err) {
      const msg = err.response?.data?.message || "Unable to start this module.";
      setError(msg);
      toast?.error(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleCompleteModule = async (mod) => {
    if (!activeSyllabus || !mod || actionLoading) return;
    try {
      setActionLoading(true);
      setError("");
      const res = await api.post(
        `/learning/syllabi/${activeSyllabus._id}/modules/${mod._id}/complete`
      );
      if (res.data?.syllabus) {
        const updated = res.data.syllabus;
        setActiveSyllabus(updated);
        if (updated.summary?.firstUnlockedModuleId) {
          setSelectedModuleId(updated.summary.firstUnlockedModuleId);
        }
      }
      toast?.success(
        res.data?.message || `Completed "${mod.title}"!`
      );
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
      await loadSyllabiAndTarget(activeSyllabus._id, true);
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        "Minimum reading time not met yet to complete this module.";
      setError(msg);
      toast?.error(msg);
    } finally {
      setActionLoading(false);
    }
  };

  const handleOpenMaterial = (mod, mat) => {
    if (mod.isLocked) {
      toast?.error("Locked module. Complete the previous module first.");
      return;
    }
    if (mod.status === "not_started") {
      toast?.warning("Click Start Module first before opening module PDFs.");
      return;
    }
    setReaderState({
      syllabusId: activeSyllabus._id,
      moduleData: mod,
      material: mat,
    });
  };

  return (
    <div className="dashboard-page">
      <DashboardHeader
        role="student"
        title="Student Lab Management"
        subtitle="Syllabus Learning & Reading Tracker"
        user={user}
        onLogout={logout}
      />

      <main className="dashboard-content">
        <div className="section-title-row" style={{ marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <button
              type="button"
              className="cancel-button"
              onClick={() => navigate("/student")}
            >
              <ArrowLeft size={15} aria-hidden="true" />
              <span>Back to Dashboard</span>
            </button>
            <h1 style={{ margin: 0, fontSize: "clamp(20px, 2.3vw, 26px)" }}>
              Syllabus Learning Workspace
            </h1>
          </div>

          <button
            type="button"
            className="view-button"
            onClick={() => loadSyllabiAndTarget(activeSyllabus?._id, true)}
            disabled={loading}
          >
            <RefreshCw
              size={15}
              className={loading ? "working-icon-animation" : ""}
              aria-hidden="true"
            />
            <span>Refresh Progress</span>
          </button>
        </div>

        {error && (
          <div className="dashboard-error" role="alert">
            {error}
          </div>
        )}

        {syllabi.length > 1 && (
          <div className="dashboard-card" style={{ padding: "14px 18px" }}>
            <div className="quick-shortcuts-grid">
              {syllabi.map((syl) => {
                const isSelected =
                  String(syl._id) === String(activeSyllabus?._id);
                return (
                  <button
                    key={syl._id}
                    type="button"
                    className={`shortcut-pill-btn${
                      isSelected ? " is-selected-pill" : ""
                    }`}
                    onClick={() => handleSelectSyllabus(syl._id)}
                  >
                    <BookOpen size={14} aria-hidden="true" />
                    <span>
                      {syl.subjectId?.subjectCode
                        ? `${syl.subjectId.subjectCode}: `
                        : ""}
                      {syl.title}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {loading && !activeSyllabus ? (
          <div className="dashboard-card">
            <p className="loading-message">
              <LoaderCircle
                size={18}
                className="working-icon-animation"
                aria-hidden="true"
              />
              <span>Loading assigned syllabus and module progress...</span>
            </p>
          </div>
        ) : !activeSyllabus ? (
          <div className="dashboard-card">
            <p className="empty-state">
              No syllabus has been assigned to you yet. Your faculty or admin will
              publish course modules here.
            </p>
          </div>
        ) : (
          <>
            {/* SYLLABUS SUMMARY HEADER CARD */}
            <section className="dashboard-card">
              <div className="section-title-row">
                <div>
                  <span className="submission-section-badge" style={{ marginBottom: 8 }}>
                    {activeSyllabus.subjectId?.name || "Subject"}{" "}
                    {activeSyllabus.subjectId?.subjectCode
                      ? `(${activeSyllabus.subjectId.subjectCode})`
                      : ""}
                  </span>
                  <h2 style={{ margin: "6px 0 4px" }}>{activeSyllabus.title}</h2>
                  {activeSyllabus.description && (
                    <p style={{ margin: 0, color: "var(--color-muted)" }}>
                      {activeSyllabus.description}
                    </p>
                  )}
                </div>

                <div className="department-info-metrics">
                  <span>
                    <GraduationCap size={14} aria-hidden="true" />
                    {activeSyllabus.summary.completedModules} /{" "}
                    {activeSyllabus.summary.totalModules} Modules Completed
                  </span>
                  <span>
                    <Clock3 size={14} aria-hidden="true" />
                    Active Reading:{" "}
                    {activeSyllabus.summary.totalActiveReadingFormatted}
                  </span>
                </div>
              </div>
            </section>

            {/* TWO-COLUMN MODULE LIST + ACTIVE MODULE WORKSPACE */}
            <div className="slwm-learning-grid">
              {/* LEFT: SEQUENTIAL MODULES SIDEBAR */}
              <aside className="dashboard-card" style={{ marginBottom: 0 }}>
                <h3 style={{ marginTop: 0, marginBottom: 12 }}>
                  Course Modules ({activeSyllabus.modules.length})
                </h3>

                {activeSyllabus.modules.length === 0 ? (
                  <p className="empty-state">No modules added to this syllabus yet.</p>
                ) : (
                  <div className="slwm-module-nav-list">
                    {activeSyllabus.modules.map((mod) => {
                      const isSelected =
                        String(mod._id) === String(selectedModule?._id);
                      const statusLabel = STATUS_LABELS[mod.status] || mod.status;

                      return (
                        <button
                          key={mod._id}
                          type="button"
                          className={`slwm-module-nav-item${
                            isSelected ? " is-active" : ""
                          }${mod.isLocked ? " is-locked" : ""}`}
                          onClick={() => {
                            if (mod.isLocked) {
                              toast?.warning(
                                `Module ${mod.order} is locked. Complete the previous module first.`
                              );
                            }
                            setSelectedModuleId(mod._id);
                          }}
                        >
                          <div className="slwm-module-nav-head">
                            <strong>
                              Module {mod.order}: {mod.title}
                            </strong>
                            <span
                              className={`status-badge ${
                                mod.status === "completed"
                                  ? "reviewed"
                                  : mod.status === "in_progress"
                                    ? "submitted"
                                    : mod.status === "locked"
                                      ? "danger-badge"
                                      : "pending"
                              }`}
                            >
                              {mod.isLocked && <Lock size={11} aria-hidden="true" />}
                              {mod.status === "completed" && (
                                <CheckCircle2 size={11} aria-hidden="true" />
                              )}
                              <span>{statusLabel}</span>
                            </span>
                          </div>
                          <small>
                            {mod.materials.length} PDF(s) · Active:{" "}
                            {mod.activeReadingFormatted}
                            {mod.minReadingMinutes > 0
                              ? ` · Min ${mod.minReadingMinutes}m`
                              : ""}
                          </small>
                        </button>
                      );
                    })}
                  </div>
                )}
              </aside>

              {/* RIGHT: SELECTED MODULE DETAIL & PDF MATERIALS */}
              <section className="dashboard-card" style={{ marginBottom: 0 }}>
                {!selectedModule ? (
                  <p className="empty-state">Select a module to begin learning.</p>
                ) : (
                  <>
                    <div className="section-title-row">
                      <div>
                        <small style={{ color: "var(--color-muted)" }}>
                          Module {selectedModule.order} of{" "}
                          {activeSyllabus.modules.length}
                        </small>
                        <h2 style={{ margin: "4px 0" }}>{selectedModule.title}</h2>
                        {selectedModule.description && (
                          <p style={{ margin: 0, color: "var(--color-text-secondary)" }}>
                            {selectedModule.description}
                          </p>
                        )}
                      </div>

                      <span
                        className={`status-badge ${
                          selectedModule.status === "completed"
                            ? "reviewed"
                            : selectedModule.status === "in_progress"
                              ? "submitted"
                              : selectedModule.status === "locked"
                                ? "danger-badge"
                                : "pending"
                        }`}
                      >
                        {STATUS_LABELS[selectedModule.status] || selectedModule.status}
                      </span>
                    </div>

                    <div className="quiz-review-summary-grid" style={{ marginBottom: 18 }}>
                      <div className="quiz-review-stat">
                        <small>Reading Time</small>
                        <strong>{selectedModule.activeReadingFormatted}</strong>
                      </div>
                      <div className="quiz-review-stat">
                        <small>Minimum Requirement</small>
                        <strong>
                          {selectedModule.minReadingMinutes > 0
                            ? `${selectedModule.minReadingMinutes} min`
                            : "Optional (None)"}
                        </strong>
                      </div>
                      <div className="quiz-review-stat">
                        <small>Started On</small>
                        <strong>
                          {selectedModule.startedAt
                            ? new Date(selectedModule.startedAt).toLocaleString()
                            : "Not Started"}
                        </strong>
                      </div>
                      <div className="quiz-review-stat">
                        <small>Completed On</small>
                        <strong>
                          {selectedModule.completedAt
                            ? new Date(selectedModule.completedAt).toLocaleString()
                            : "Pending"}
                        </strong>
                      </div>
                    </div>

                    {selectedModule.isLocked ? (
                      <div className="dashboard-warning" role="status">
                        <Lock size={16} aria-hidden="true" />
                        <span>
                          <strong>Module Locked:</strong> Complete Module{" "}
                          {selectedModule.order - 1} before starting or viewing PDFs in
                          this module.
                        </span>
                      </div>
                    ) : selectedModule.status === "not_started" ? (
                      <div className="slwm-start-module-cta">
                        <p style={{ margin: "0 0 12px", color: "var(--color-text-secondary)" }}>
                          Click <strong>Start Module</strong> to record your module start
                          time and unlock the attached PDF study materials with live reading
                          progress tracking.
                        </p>
                        <button
                          type="button"
                          className="edit-button"
                          onClick={() => handleStartModule(selectedModule)}
                          disabled={actionLoading}
                        >
                          <Play size={15} aria-hidden="true" />
                          <span>
                            {actionLoading ? "Starting..." : "Start Module"}
                          </span>
                        </button>
                      </div>
                    ) : (
                      <>
                        {/* ACTIVE / COMPLETED PDF LEARNING MATERIALS */}
                        <div style={{ marginBottom: 20 }}>
                          <h3 style={{ marginBottom: 10 }}>
                            PDF Study Materials ({selectedModule.materials.length})
                          </h3>

                          {selectedModule.materials.length === 0 ? (
                            <p className="empty-state">
                              No PDF materials uploaded for this module.
                            </p>
                          ) : (
                            <div className="slwm-materials-stack">
                              {selectedModule.materials.map((mat) => {
                                const hasStartedMat =
                                  mat.activeReadingSeconds > 0 ||
                                  mat.lastViewedPage > 1 ||
                                  Boolean(mat.lastReadAt);

                                return (
                                  <div key={mat._id} className="slwm-material-card">
                                    <div className="slwm-material-info">
                                      <div className="slwm-pdf-title-row">
                                        <FileText size={17} aria-hidden="true" />
                                        <strong>{mat.title}</strong>
                                      </div>
                                      <div className="slwm-material-meta-row">
                                        {mat.pageCount > 0 && (
                                          <span>
                                            {mat.pageCount}{" "}
                                            {mat.pageCount === 1 ? "page" : "pages"}
                                          </span>
                                        )}
                                        <span>
                                          Reading Time:{" "}
                                          <strong>{mat.activeReadingFormatted}</strong>
                                        </span>
                                        <span>
                                          Pages Viewed: {mat.pagesViewedCount}
                                          {mat.pageCount > 0
                                            ? ` / ${mat.pageCount}`
                                            : ""}
                                        </span>
                                        {hasStartedMat && (
                                          <span>Last Page: {mat.lastViewedPage}</span>
                                        )}
                                      </div>
                                      {mat.minReadingMinutes > 0 && (
                                        <span
                                          className={`slwm-material-req-badge ${
                                            mat.remainingRequiredSeconds > 0
                                              ? "is-pending"
                                              : "is-complete"
                                          }`}
                                        >
                                          {mat.remainingRequiredSeconds > 0 ? (
                                            <Clock3 size={12} aria-hidden="true" />
                                          ) : (
                                            <CheckCircle2 size={12} aria-hidden="true" />
                                          )}
                                          <span>
                                            {mat.remainingRequiredSeconds > 0
                                              ? `Min required: ${mat.minReadingMinutes} min · Remaining: ${formatHMS(
                                                  mat.remainingRequiredSeconds
                                                )}`
                                              : `Minimum ${mat.minReadingMinutes} min reading completed`}
                                          </span>
                                        </span>
                                      )}
                                    </div>

                                    <button
                                      type="button"
                                      className="view-button"
                                      onClick={() =>
                                        handleOpenMaterial(selectedModule, mat)
                                      }
                                    >
                                      <Play size={14} aria-hidden="true" />
                                      <span>
                                        {hasStartedMat
                                          ? `Continue Learning (Page ${mat.lastViewedPage})`
                                          : "Open PDF Reader"}
                                      </span>
                                    </button>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>

                        {/* EXPLICIT MARK AS COMPLETE ACTION */}
                        {selectedModule.status === "in_progress" && (
                          <div className="slwm-complete-module-bar">
                            <div>
                              <strong>Ready to finish this module?</strong>
                              <small style={{ display: "block", color: "var(--color-muted)" }}>
                                {selectedModule.canComplete
                                  ? "All required reading durations are satisfied. Click Mark as Complete to unlock the next module."
                                  : `Minimum reading duration still required (${formatReadableDuration(
                                      Math.max(
                                        selectedModule.remainingRequiredSeconds,
                                        ...selectedModule.materials.map(
                                          (m) => m.remainingRequiredSeconds || 0
                                        ),
                                        0
                                      )
                                    )} remaining).`}
                              </small>
                            </div>

                            <button
                              type="button"
                              className="edit-button"
                              onClick={() => handleCompleteModule(selectedModule)}
                              disabled={
                                actionLoading || !selectedModule.canComplete
                              }
                            >
                              <CheckCircle2 size={15} aria-hidden="true" />
                              <span>
                                {actionLoading
                                  ? "Completing..."
                                  : "Mark as Complete"}
                              </span>
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </>
                )}
              </section>
            </div>
          </>
        )}
      </main>

      {readerState && (
        <PdfLearningReader
          open={Boolean(readerState)}
          onClose={() => setReaderState(null)}
          syllabusId={readerState.syllabusId}
          moduleData={readerState.moduleData}
          material={readerState.material}
          onStatsUpdated={async () => {
            await loadSyllabiAndTarget(activeSyllabus?._id, true);
          }}
        />
      )}
    </div>
  );
};

export default StudentLearning;
