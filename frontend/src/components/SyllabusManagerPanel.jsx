import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  Clock3,
  FilePlus2,
  FileText,
  Layers,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  Users,
} from "lucide-react";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { formatHMS, formatReadableDuration } from "../utils/learningTime";

const STATUS_LABELS = {
  not_started: "Not Started",
  in_progress: "In Progress",
  completed: "Completed",
  locked: "Locked",
};

/**
 * Shared Faculty & Admin Syllabus, Module, PDF Minimum Duration,
 * and Reading Analytics workspace. Respects strict backend subject/student scoping.
 */
const SyllabusManagerPanel = ({
  role = "faculty",
  subjects = [],
  students = [],
}) => {
  const toast = useToast();

  const [syllabi, setSyllabi] = useState([]);
  const [selectedSyllabusId, setSelectedSyllabusId] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Create syllabus form
  const [newSyllabus, setNewSyllabus] = useState({
    subjectId: "",
    title: "",
    description: "",
    assignedStudents: [],
  });
  const [studentPickerFilter, setStudentPickerFilter] = useState("");

  // Edit assigned students on selected syllabus
  const [editingStudents, setEditingStudents] = useState(null);

  // Add module form
  const [newModule, setNewModule] = useState({
    title: "",
    description: "",
    minReadingMinutes: "0",
  });

  // Inline module & PDF duration edit buffers
  const [moduleMinsDraft, setModuleMinsDraft] = useState({});
  const [materialMinsDraft, setMaterialMinsDraft] = useState({});
  const [pdfUploadForm, setPdfUploadForm] = useState({});

  // Reading Analytics
  const [analyticsSummary, setAnalyticsSummary] = useState(null);
  const [analyticsRows, setAnalyticsRows] = useState([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsSearch, setAnalyticsSearch] = useState("");
  const [analyticsSubjectFilter, setAnalyticsSubjectFilter] = useState("");

  const loadSyllabiAndAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setAnalyticsLoading(true);

      const [sylRes, anaRes] = await Promise.all([
        api.get("/learning/syllabi"),
        api.get("/learning/analytics/overview", {
          params: {
            ...(analyticsSubjectFilter ? { subjectId: analyticsSubjectFilter } : {}),
          },
        }),
      ]);

      const loadedSyllabi = sylRes.data?.syllabi || [];
      setSyllabi(loadedSyllabi);
      setAnalyticsSummary(anaRes.data?.summary || null);
      setAnalyticsRows(anaRes.data?.rows || []);

      setSelectedSyllabusId((prev) => {
        if (prev && loadedSyllabi.some((s) => String(s._id) === String(prev))) {
          return prev;
        }
        return loadedSyllabi[0]?._id || "";
      });
    } catch (err) {
      toast?.error(
        err.response?.data?.message || "Failed to load syllabi and reading analytics."
      );
    } finally {
      setLoading(false);
      setAnalyticsLoading(false);
    }
  }, [analyticsSubjectFilter, toast]);

  useEffect(() => {
    loadSyllabiAndAnalytics();
  }, [loadSyllabiAndAnalytics]);

  const activeSyllabus =
    syllabi.find((s) => String(s._id) === String(selectedSyllabusId)) || null;

  const filteredAnalyticsRows = analyticsRows.filter((row) => {
    const q = analyticsSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(row.studentName || "").toLowerCase().includes(q) ||
      String(row.enrollmentNumber || "").toLowerCase().includes(q) ||
      String(row.subjectName || "").toLowerCase().includes(q) ||
      String(row.moduleName || "").toLowerCase().includes(q) ||
      String(row.materialName || "").toLowerCase().includes(q)
    );
  });

  const filteredPickerStudents = students.filter((st) => {
    const q = studentPickerFilter.trim().toLowerCase();
    if (!q) return true;
    return (
      String(st.name || "").toLowerCase().includes(q) ||
      String(st.enrollmentNumber || "").toLowerCase().includes(q) ||
      String(st.department || "").toLowerCase().includes(q)
    );
  });

  const handleToggleCreateStudent = (studentId) => {
    setNewSyllabus((prev) => {
      const exists = prev.assignedStudents.includes(studentId);
      return {
        ...prev,
        assignedStudents: exists
          ? prev.assignedStudents.filter((id) => id !== studentId)
          : [...prev.assignedStudents, studentId],
      };
    });
  };

  const handleCreateSyllabus = async (e) => {
    e.preventDefault();
    if (!newSyllabus.subjectId || !newSyllabus.title.trim()) {
      toast?.error("Please choose a subject and enter a syllabus title.");
      return;
    }

    try {
      setSaving(true);
      const res = await api.post("/learning/syllabi", {
        ...newSyllabus,
        title: newSyllabus.title.trim(),
        description: newSyllabus.description.trim(),
      });
      toast?.success("Syllabus created! Now add sequential modules and study PDFs.");
      setNewSyllabus({
        subjectId: "",
        title: "",
        description: "",
        assignedStudents: [],
      });
      if (res.data?.syllabus?._id) {
        setSelectedSyllabusId(res.data.syllabus._id);
      }
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to create syllabus.");
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAssignedStudents = async () => {
    if (!activeSyllabus || !editingStudents) return;
    try {
      setSaving(true);
      await api.patch(`/learning/syllabi/${activeSyllabus._id}`, {
        assignedStudents: editingStudents,
      });
      toast?.success("Assigned students updated successfully.");
      setEditingStudents(null);
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to update student assignment.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteSyllabus = async (syl) => {
    if (
      !window.confirm(
        `Delete syllabus "${syl.title}" along with all attached modules, PDFs, and reading history?`
      )
    ) {
      return;
    }

    try {
      setSaving(true);
      await api.delete(`/learning/syllabi/${syl._id}`);
      toast?.success("Syllabus deleted successfully.");
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to delete syllabus.");
    } finally {
      setSaving(false);
    }
  };

  const handleAddModule = async (e) => {
    e.preventDefault();
    if (!activeSyllabus) return;
    if (!newModule.title.trim()) {
      toast?.error("Module title is required.");
      return;
    }

    try {
      setSaving(true);
      await api.post(`/learning/syllabi/${activeSyllabus._id}/modules`, {
        title: newModule.title.trim(),
        description: newModule.description.trim(),
        minReadingMinutes: Number(newModule.minReadingMinutes || 0),
      });
      toast?.success("Sequential module added.");
      setNewModule({ title: "", description: "", minReadingMinutes: "0" });
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to add module.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateModuleDuration = async (mod) => {
    if (!activeSyllabus) return;
    const rawDraft =
      moduleMinsDraft[mod._id] ?? String(mod.minReadingMinutes ?? 0);
    const parsed = Number(rawDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 600) {
      toast?.error("Minimum reading time must be between 0 and 600 minutes.");
      return;
    }

    try {
      setSaving(true);
      await api.patch(
        `/learning/syllabi/${activeSyllabus._id}/modules/${mod._id}`,
        { minReadingMinutes: parsed }
      );
      toast?.success(`Updated minimum reading time for "${mod.title}".`);
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to update module duration.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteModule = async (mod) => {
    if (
      !activeSyllabus ||
      !window.confirm(`Delete Module "${mod.title}" and its PDFs?`)
    ) {
      return;
    }

    try {
      setSaving(true);
      await api.delete(
        `/learning/syllabi/${activeSyllabus._id}/modules/${mod._id}`
      );
      toast?.success("Module deleted successfully.");
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to delete module.");
    } finally {
      setSaving(false);
    }
  };

  const handleUploadModulePdf = async (e, moduleId) => {
    e.preventDefault();
    const formEl = e.currentTarget;
    if (!activeSyllabus) return;
    const draft = pdfUploadForm[moduleId] || {};
    if (!draft.file) {
      toast?.error("Please select a valid PDF file to upload.");
      return;
    }

    try {
      setSaving(true);
      const fd = new FormData();
      fd.append("pdf", draft.file);
      if (draft.title?.trim()) fd.append("title", draft.title.trim());
      fd.append(
        "minReadingMinutes",
        String(Number(draft.minReadingMinutes || 0))
      );

      await api.post(
        `/learning/syllabi/${activeSyllabus._id}/modules/${moduleId}/materials`,
        fd
      );
      toast?.success("Study PDF uploaded cleanly.");
      setPdfUploadForm((prev) => ({
        ...prev,
        [moduleId]: { title: "", minReadingMinutes: "0", file: null },
      }));
      const fileInput = formEl?.querySelector('input[type="file"]');
      if (fileInput) fileInput.value = "";
      window.dispatchEvent(new CustomEvent("slwm:refresh-notifications"));
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to upload PDF material.");
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePdfDuration = async (moduleId, mat) => {
    if (!activeSyllabus) return;
    const rawDraft =
      materialMinsDraft[mat._id] ?? String(mat.minReadingMinutes ?? 0);
    const parsed = Number(rawDraft);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 600) {
      toast?.error("Minimum PDF reading time must be between 0 and 600 minutes.");
      return;
    }

    try {
      setSaving(true);
      await api.patch(
        `/learning/syllabi/${activeSyllabus._id}/modules/${moduleId}/materials/${mat._id}`,
        { minReadingMinutes: parsed }
      );
      toast?.success(`Updated reading requirement for "${mat.title}".`);
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to update PDF settings.");
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePdf = async (moduleId, mat) => {
    if (
      !activeSyllabus ||
      !window.confirm(`Delete PDF "${mat.title}"?`)
    ) {
      return;
    }

    try {
      setSaving(true);
      await api.delete(
        `/learning/syllabi/${activeSyllabus._id}/modules/${moduleId}/materials/${mat._id}`
      );
      toast?.success("PDF material deleted.");
      await loadSyllabiAndAnalytics();
    } catch (err) {
      toast?.error(err.response?.data?.message || "Failed to delete PDF.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      {/* SYLLABUS & SEQUENTIAL MODULE BUILDER */}
      <section id="syllabus-management" className="dashboard-card">
        <div className="section-title-row">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BookOpen size={20} className="section-title-icon" aria-hidden="true" />
              <span>Syllabus, Learning Modules &amp; Reading Duration Control</span>
            </h2>
            <small style={{ color: "var(--color-muted)" }}>
              {role === "faculty"
                ? "Create syllabi for your assigned subjects, organize sequential modules, upload PDF learning materials, and optionally configure minimum reading durations."
                : "Create or manage subject syllabi, sequential modules, PDF study materials, and optional minimum reading duration requirements."}
            </small>
          </div>
          <button
            type="button"
            className="view-button"
            onClick={loadSyllabiAndAnalytics}
            disabled={loading}
          >
            <RefreshCw
              size={14}
              className={loading ? "working-icon-animation" : ""}
              aria-hidden="true"
            />
            <span>Refresh Syllabi</span>
          </button>
        </div>

        <div className="slwm-syllabus-workspace-grid">
          {/* LEFT: CREATE NEW SYLLABUS */}
          <form
            onSubmit={handleCreateSyllabus}
            className="dashboard-form slwm-inline-subcard slwm-syllabus-form-card"
          >
            <h3 style={{ margin: "0 0 6px" }}>Create New Syllabus</h3>

            <label>Subject *</label>
            <select
              value={newSyllabus.subjectId}
              onChange={(e) =>
                setNewSyllabus((prev) => ({ ...prev, subjectId: e.target.value }))
              }
              required
            >
              <option value="">Select Subject</option>
              {subjects.map((sub) => (
                <option key={sub._id} value={sub._id}>
                  {sub.name} ({sub.subjectCode})
                </option>
              ))}
            </select>

            <label>Syllabus Title *</label>
            <input
              type="text"
              placeholder="e.g., Data Structures & Algorithms Lab Syllabus"
              value={newSyllabus.title}
              onChange={(e) =>
                setNewSyllabus((prev) => ({ ...prev, title: e.target.value }))
              }
              required
            />

            <label>Description</label>
            <textarea
              rows={2}
              placeholder="Course objectives and module structure overview..."
              value={newSyllabus.description}
              onChange={(e) =>
                setNewSyllabus((prev) => ({ ...prev, description: e.target.value }))
              }
            />

            <div className="slwm-student-picker-head">
              <label style={{ margin: 0 }}>
                Assign Students ({newSyllabus.assignedStudents.length} selected)
              </label>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ minHeight: 28, padding: "2px 8px", fontSize: 11.5 }}
                  onClick={() =>
                    setNewSyllabus((prev) => ({
                      ...prev,
                      assignedStudents: filteredPickerStudents.map((s) => s._id),
                    }))
                  }
                >
                  Select Visible
                </button>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ minHeight: 28, padding: "2px 8px", fontSize: 11.5 }}
                  onClick={() =>
                    setNewSyllabus((prev) => ({ ...prev, assignedStudents: [] }))
                  }
                >
                  Clear
                </button>
              </div>
            </div>

            <input
              type="search"
              placeholder="Filter students by name, enrollment, department..."
              value={studentPickerFilter}
              onChange={(e) => setStudentPickerFilter(e.target.value)}
            />

            <div className="student-checkbox-list" data-lenis-prevent style={{ maxHeight: 150 }}>
              {filteredPickerStudents.length === 0 ? (
                <small style={{ color: "var(--color-muted)" }}>
                  No matching students.
                </small>
              ) : (
                filteredPickerStudents.map((st) => (
                  <label key={st._id} className="student-checkbox-item">
                    <input
                      type="checkbox"
                      checked={newSyllabus.assignedStudents.includes(st._id)}
                      onChange={() => handleToggleCreateStudent(st._id)}
                    />
                    <span>
                      {st.name}
                      {st.enrollmentNumber ? ` (${st.enrollmentNumber})` : ""}
                    </span>
                  </label>
                ))
              )}
            </div>

            <button type="submit" disabled={saving || subjects.length === 0}>
              <FilePlus2 size={15} aria-hidden="true" />
              <span>{saving ? "Creating..." : "Create Syllabus"}</span>
            </button>
          </form>

          {/* RIGHT: EXISTING SYLLABI & SELECTED MODULE CONFIG */}
          <div className="slwm-syllabus-manager-pane">
            {syllabi.length === 0 ? (
              <p className="empty-state">
                No syllabi created yet. Use the form to create a subject syllabus first.
              </p>
            ) : (
              <>
                <div className="slwm-syllabus-selector-row">
                  <select
                    value={selectedSyllabusId}
                    onChange={(e) => {
                      setSelectedSyllabusId(e.target.value);
                      setEditingStudents(null);
                    }}
                    aria-label="Select syllabus to configure"
                  >
                    {syllabi.map((syl) => (
                      <option key={syl._id} value={syl._id}>
                        {syl.subjectId?.subjectCode
                          ? `[${syl.subjectId.subjectCode}] `
                          : ""}
                        {syl.title} ({syl.modules?.length || 0} modules)
                      </option>
                    ))}
                  </select>

                  {activeSyllabus && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <button
                        type="button"
                        className="view-button"
                        onClick={() =>
                          setEditingStudents(
                            editingStudents
                              ? null
                              : (activeSyllabus.assignedStudents || []).map((s) =>
                                  String(s._id || s)
                                )
                          )
                        }
                      >
                        <Users size={14} aria-hidden="true" />
                        <span>
                          Students ({activeSyllabus.assignedStudents?.length || 0})
                        </span>
                      </button>
                      <button
                        type="button"
                        className="danger-button"
                        onClick={() => handleDeleteSyllabus(activeSyllabus)}
                        disabled={saving}
                      >
                        <Trash2 size={14} aria-hidden="true" />
                        <span>Delete Syllabus</span>
                      </button>
                    </div>
                  )}
                </div>

                {activeSyllabus && editingStudents && (
                  <div className="slwm-inline-subcard" style={{ marginBottom: 14 }}>
                    <div className="slwm-student-picker-head">
                      <strong>Update Assigned Students</strong>
                      <div style={{ display: "flex", gap: 6 }}>
                        <button
                          type="button"
                          className="cancel-button"
                          style={{ minHeight: 28, padding: "2px 8px", fontSize: 11.5 }}
                          onClick={() =>
                            setEditingStudents(students.map((s) => String(s._id)))
                          }
                        >
                          Select All
                        </button>
                        <button
                          type="button"
                          className="edit-button"
                          style={{ minHeight: 28, padding: "2px 10px", fontSize: 11.5 }}
                          onClick={handleSaveAssignedStudents}
                          disabled={saving}
                        >
                          <Save size={12} aria-hidden="true" />
                          <span>Save Assignment</span>
                        </button>
                      </div>
                    </div>
                    <div className="student-checkbox-list" data-lenis-prevent style={{ maxHeight: 130 }}>
                      {students.map((st) => {
                        const sid = String(st._id);
                        return (
                          <label key={sid} className="student-checkbox-item">
                            <input
                              type="checkbox"
                              checked={editingStudents.includes(sid)}
                              onChange={() =>
                                setEditingStudents((prev) =>
                                  prev.includes(sid)
                                    ? prev.filter((x) => x !== sid)
                                    : [...prev, sid]
                                )
                              }
                            />
                            <span>
                              {st.name}
                              {st.enrollmentNumber ? ` (${st.enrollmentNumber})` : ""}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {activeSyllabus && (
                  <>
                    {/* ADD MODULE FORM */}
                    <form
                      onSubmit={handleAddModule}
                      className="slwm-inline-subcard"
                    >
                      <h4 className="slwm-subcard-title">
                        <Layers size={15} aria-hidden="true" />
                        <span>Add Sequential Module to &ldquo;{activeSyllabus.title}&rdquo;</span>
                      </h4>
                      <div className="slwm-inline-form-grid">
                        <div className="slwm-labeled-field">
                          <label htmlFor="new-module-title">Module Title *</label>
                          <input
                            id="new-module-title"
                            type="text"
                            placeholder="e.g., Module 1: Getting Started"
                            value={newModule.title}
                            onChange={(e) =>
                              setNewModule((prev) => ({
                                ...prev,
                                title: e.target.value,
                              }))
                            }
                            required
                          />
                        </div>
                        <div className="slwm-labeled-field">
                          <label htmlFor="new-module-min">Min Reading (min)</label>
                          <input
                            id="new-module-min"
                            type="number"
                            min={0}
                            max={600}
                            step={0.5}
                            placeholder="0"
                            title="Optional minimum reading time in minutes (0 = no requirement)"
                            value={newModule.minReadingMinutes}
                            onChange={(e) =>
                              setNewModule((prev) => ({
                                ...prev,
                                minReadingMinutes: e.target.value,
                              }))
                            }
                          />
                        </div>
                        <button type="submit" className="edit-button slwm-add-module-btn" disabled={saving}>
                          <Plus size={14} aria-hidden="true" />
                          <span>Add Module</span>
                        </button>
                      </div>
                      <div className="slwm-labeled-field" style={{ marginTop: 10 }}>
                        <label htmlFor="new-module-desc">Module Description (Optional)</label>
                        <input
                          id="new-module-desc"
                          type="text"
                          placeholder="Brief overview of module learning objectives..."
                          value={newModule.description}
                          onChange={(e) =>
                            setNewModule((prev) => ({
                              ...prev,
                              description: e.target.value,
                            }))
                          }
                        />
                      </div>
                    </form>

                    {/* MODULE LIST & PDF CONFIG */}
                    <div className="slwm-modules-builder-list">
                      {(activeSyllabus.modules || []).length === 0 ? (
                        <p className="empty-state">
                          No modules added yet. Add Module 1 above.
                        </p>
                      ) : (
                        [...activeSyllabus.modules]
                          .sort((a, b) => a.order - b.order)
                          .map((mod) => {
                            const draftUpload = pdfUploadForm[mod._id] || {
                              title: "",
                              minReadingMinutes: "0",
                              file: null,
                            };

                            return (
                              <div key={mod._id} className="slwm-module-builder-card">
                                <div className="slwm-module-builder-head">
                                  <div className="slwm-module-title-block">
                                    <strong>
                                      Module {mod.order}: {mod.title}
                                    </strong>
                                    {mod.description && (
                                      <small>{mod.description}</small>
                                    )}
                                  </div>

                                  <div className="slwm-duration-control-row">
                                    <label htmlFor={`mod-min-${mod._id}`}>
                                      Min Reading (min)
                                    </label>
                                    <input
                                      id={`mod-min-${mod._id}`}
                                      type="number"
                                      min={0}
                                      max={600}
                                      step={0.5}
                                      value={
                                        moduleMinsDraft[mod._id] ??
                                        String(mod.minReadingMinutes ?? 0)
                                      }
                                      onChange={(e) =>
                                        setModuleMinsDraft((prev) => ({
                                          ...prev,
                                          [mod._id]: e.target.value,
                                        }))
                                      }
                                    />
                                    <button
                                      type="button"
                                      className="view-button slwm-compact-btn"
                                      onClick={() => handleUpdateModuleDuration(mod)}
                                      disabled={saving}
                                    >
                                      <Save size={13} aria-hidden="true" />
                                      <span>Save</span>
                                    </button>
                                    <button
                                      type="button"
                                      className="danger-button slwm-compact-btn"
                                      aria-label={`Delete module ${mod.title}`}
                                      onClick={() => handleDeleteModule(mod)}
                                      disabled={saving}
                                    >
                                      <Trash2 size={13} aria-hidden="true" />
                                    </button>
                                  </div>
                                </div>

                                {/* UPLOAD PDF FORM */}
                                <form
                                  onSubmit={(e) => handleUploadModulePdf(e, mod._id)}
                                  className="slwm-pdf-upload-grid"
                                >
                                  <div className="slwm-labeled-field">
                                    <label htmlFor={`pdf-title-${mod._id}`}>PDF Material Title</label>
                                    <input
                                      id={`pdf-title-${mod._id}`}
                                      type="text"
                                      placeholder="e.g., Unit 1 Notes"
                                      value={draftUpload.title || ""}
                                      onChange={(e) =>
                                        setPdfUploadForm((prev) => ({
                                          ...prev,
                                          [mod._id]: {
                                            ...draftUpload,
                                            title: e.target.value,
                                          },
                                        }))
                                      }
                                    />
                                  </div>
                                  <div className="slwm-labeled-field">
                                    <label htmlFor={`pdf-mins-${mod._id}`}>PDF Min (min)</label>
                                    <input
                                      id={`pdf-mins-${mod._id}`}
                                      type="number"
                                      min={0}
                                      max={600}
                                      step={0.5}
                                      title="Optional minimum PDF reading duration (minutes)"
                                      placeholder="0"
                                      value={draftUpload.minReadingMinutes ?? "0"}
                                      onChange={(e) =>
                                        setPdfUploadForm((prev) => ({
                                          ...prev,
                                          [mod._id]: {
                                            ...draftUpload,
                                            minReadingMinutes: e.target.value,
                                          },
                                        }))
                                      }
                                    />
                                  </div>
                                  <div className="slwm-labeled-field slwm-pdf-file-field">
                                    <label>PDF Document</label>
                                    <label className="slwm-file-picker-label">
                                      <FileText size={14} aria-hidden="true" />
                                      <span className="slwm-file-picker-text">
                                        {draftUpload.file
                                          ? draftUpload.file.name
                                          : "Choose PDF file..."}
                                      </span>
                                      <input
                                        type="file"
                                        accept=".pdf,application/pdf"
                                        className="slwm-sr-only-file-input"
                                        aria-label={`Choose PDF file for ${mod.title}`}
                                        onChange={(e) =>
                                          setPdfUploadForm((prev) => ({
                                            ...prev,
                                            [mod._id]: {
                                              ...draftUpload,
                                              file: e.target.files?.[0] || null,
                                            },
                                          }))
                                        }
                                      />
                                    </label>
                                  </div>
                                  <button
                                    type="submit"
                                    className="view-button slwm-upload-pdf-btn"
                                    disabled={saving}
                                  >
                                    <Upload size={14} aria-hidden="true" />
                                    <span>Upload PDF</span>
                                  </button>
                                </form>

                                {/* EXISTING PDFS IN MODULE */}
                                {(mod.materials || []).length > 0 && (
                                  <div className="slwm-builder-pdf-list">
                                    {mod.materials.map((mat) => (
                                      <div key={mat._id} className="slwm-builder-pdf-item">
                                        <div className="slwm-pdf-title-row">
                                          <FileText size={15} aria-hidden="true" />
                                          <span>
                                            <strong>{mat.title}</strong>{" "}
                                            <small style={{ color: "var(--color-muted)" }}>
                                              ({mat.pageCount || 0}{" "}
                                              {mat.pageCount === 1 ? "page" : "pages"})
                                            </small>
                                          </span>
                                        </div>

                                        <div className="slwm-duration-control-row">
                                          <label htmlFor={`mat-min-${mat._id}`}>
                                            PDF Min (min)
                                          </label>
                                          <input
                                            id={`mat-min-${mat._id}`}
                                            type="number"
                                            min={0}
                                            max={600}
                                            step={0.5}
                                            value={
                                              materialMinsDraft[mat._id] ??
                                              String(mat.minReadingMinutes ?? 0)
                                            }
                                            onChange={(e) =>
                                              setMaterialMinsDraft((prev) => ({
                                                ...prev,
                                                [mat._id]: e.target.value,
                                              }))
                                            }
                                          />
                                          <button
                                            type="button"
                                            className="cancel-button slwm-compact-btn"
                                            onClick={() =>
                                              handleUpdatePdfDuration(mod._id, mat)
                                            }
                                            disabled={saving}
                                          >
                                            Save
                                          </button>
                                          <button
                                            type="button"
                                            className="danger-button slwm-compact-btn"
                                            aria-label={`Delete PDF ${mat.title}`}
                                            onClick={() => handleDeletePdf(mod._id, mat)}
                                            disabled={saving}
                                          >
                                            <Trash2 size={13} aria-hidden="true" />
                                          </button>
                                        </div>
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            );
                          })
                      )}
                    </div>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </section>

      {/* FACULTY / ADMIN READING ANALYTICS */}
      <section id="reading-analytics" className="dashboard-card">
        <div className="section-title-row">
          <div>
            <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <BarChart3 size={20} className="section-title-icon" aria-hidden="true" />
              <span>Student Reading &amp; Module Analytics</span>
            </h2>
            <small style={{ color: "var(--color-muted)" }}>
              {role === "faculty"
                ? "Verified reading durations, pages viewed, and module completion scoped strictly to your assigned subjects."
                : "Platform-wide student syllabus reading times, pages viewed, and sequential module completion."}
            </small>
          </div>
          <button
            type="button"
            className="view-button"
            onClick={loadSyllabiAndAnalytics}
            disabled={analyticsLoading}
          >
            <Clock3 size={14} aria-hidden="true" />
            <span>
              Total Reading:{" "}
              {analyticsSummary?.totalActiveReadingFormatted || "00:00:00"}
            </span>
          </button>
        </div>

        <div className="filter-toolbar">
          <div className="filter-search-wrap">
            <Search size={15} className="filter-search-icon" aria-hidden="true" />
            <input
              type="search"
              placeholder="Search student, enrollment no., subject, module, or PDF..."
              value={analyticsSearch}
              onChange={(e) => setAnalyticsSearch(e.target.value)}
              aria-label="Filter reading analytics"
            />
          </div>

          <select
            value={analyticsSubjectFilter}
            onChange={(e) => setAnalyticsSubjectFilter(e.target.value)}
            aria-label="Filter reading analytics by subject"
          >
            <option value="">All Authorized Subjects</option>
            {subjects.map((sub) => (
              <option key={sub._id} value={sub._id}>
                {sub.name} ({sub.subjectCode})
              </option>
            ))}
          </select>
        </div>

        {analyticsLoading && analyticsRows.length === 0 ? (
          <p className="loading-message">
            <LoaderCircle
              size={18}
              className="working-icon-animation"
              aria-hidden="true"
            />
            <span>Loading reading analytics...</span>
          </p>
        ) : filteredAnalyticsRows.length === 0 ? (
          <p className="empty-state">
            No student reading analytics available for this filter yet.
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th style={{ minWidth: 160 }}>Student</th>
                  <th style={{ minWidth: 150 }}>Subject</th>
                  <th style={{ minWidth: 160 }}>Module</th>
                  <th style={{ minWidth: 160 }}>PDF Material</th>
                  <th style={{ minWidth: 120 }}>Active Reading</th>
                  <th style={{ minWidth: 105 }}>Pages Viewed</th>
                  <th style={{ minWidth: 145 }}>Module Start</th>
                  <th style={{ minWidth: 145 }}>Last Activity</th>
                  <th style={{ minWidth: 120 }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredAnalyticsRows.map((row) => (
                  <tr key={row.rowKey}>
                    <td>
                      <strong>{row.studentName}</strong>
                      <small style={{ display: "block", color: "var(--color-muted)" }}>
                        {row.enrollmentNumber}
                      </small>
                    </td>
                    <td>
                      {row.subjectName}{" "}
                      {row.subjectCode ? `(${row.subjectCode})` : ""}
                    </td>
                    <td>
                      M{row.moduleOrder}: {row.moduleName}
                    </td>
                    <td>{row.materialName}</td>
                    <td>
                      <strong>
                        {row.activeReadingFormatted ||
                          formatHMS(row.activeReadingSeconds)}
                      </strong>{" "}
                      <small style={{ color: "var(--color-muted)" }}>
                        ({formatReadableDuration(row.activeReadingSeconds)})
                      </small>
                    </td>
                    <td>
                      {row.pagesViewedCount}
                      {row.totalPages > 0 ? ` / ${row.totalPages}` : ""}
                    </td>
                    <td>
                      {row.startedAt
                        ? new Date(row.startedAt).toLocaleString()
                        : "—"}
                    </td>
                    <td>
                      {row.lastReadingAt
                        ? new Date(row.lastReadingAt).toLocaleString()
                        : "—"}
                    </td>
                    <td>
                      <span
                        className={`status-badge ${
                          row.moduleStatus === "completed"
                            ? "reviewed"
                            : row.moduleStatus === "in_progress"
                              ? "submitted"
                              : row.moduleStatus === "locked"
                                ? "danger-badge"
                                : "pending"
                        }`}
                      >
                        {STATUS_LABELS[row.moduleStatus] || row.moduleStatus}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
};

export default SyllabusManagerPanel;
