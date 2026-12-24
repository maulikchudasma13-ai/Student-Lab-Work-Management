import { useCallback, useEffect, useMemo, useState } from "react";
import {
  CalendarDays,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  LoaderCircle,
  RefreshCw,
  Save,
  Search,
  Users,
  X,
} from "lucide-react";
import api from "../api/axios";
import { useToast } from "../context/ToastContext";
import { MotionCard } from "./MotionPrimitives";
import PaginationControls from "./PaginationControls";

const ATTENDANCE_PAGE_SIZE = 12;

const getTodayKey = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const QuickAttendancePanel = ({
  subjects = [],
  practicals = [],
  students = [],
  onSaved,
}) => {
  const toast = useToast();

  const [selectedSubjectId, setSelectedSubjectId] = useState("");
  const [selectedPracticalId, setSelectedPracticalId] = useState("");
  const [attendanceDate, setAttendanceDate] = useState(getTodayKey);
  const [searchTerm, setSearchTerm] = useState("");
  const [studentPage, setStudentPage] = useState(1);

  // Map studentId -> { status, remarks }
  const [draftMap, setDraftMap] = useState({});
  const [savedForSelection, setSavedForSelection] = useState([]);
  const [recentRecords, setRecentRecords] = useState([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!selectedSubjectId && subjects.length > 0) {
      setSelectedSubjectId(subjects[0]._id);
    }
  }, [subjects, selectedSubjectId]);

  const filteredPracticals = useMemo(
    () =>
      practicals.filter(
        (p) =>
          !selectedSubjectId ||
          String(p.subjectId?._id || p.subjectId) === String(selectedSubjectId)
      ),
    [practicals, selectedSubjectId]
  );

  useEffect(() => {
    if (
      selectedPracticalId &&
      !filteredPracticals.some((p) => p._id === selectedPracticalId)
    ) {
      setSelectedPracticalId("");
    }
  }, [filteredPracticals, selectedPracticalId]);

  const selectedSubject = useMemo(
    () => subjects.find((s) => s._id === selectedSubjectId) || null,
    [subjects, selectedSubjectId]
  );

  const selectedPractical = useMemo(
    () => filteredPracticals.find((p) => p._id === selectedPracticalId) || null,
    [filteredPracticals, selectedPracticalId]
  );

  const loadAttendanceSheet = useCallback(async () => {
    if (!selectedSubjectId || !attendanceDate) {
      setSavedForSelection([]);
      return;
    }

    try {
      setLoadingSheet(true);
      setError("");
      const [sheetRes, recentRes] = await Promise.all([
        api.get("/attendance", {
          params: {
            subjectId: selectedSubjectId,
            date: attendanceDate,
            ...(selectedPracticalId ? { practicalId: selectedPracticalId } : {}),
          },
        }),
        api.get("/attendance", {
          params: { subjectId: selectedSubjectId },
        }),
      ]);

      const sheetRecords = sheetRes.data?.records || [];
      setSavedForSelection(sheetRecords);
      setRecentRecords((recentRes.data?.records || []).slice(0, 12));

      const nextDraft = {};
      for (const st of students) {
        const existing = sheetRecords.find(
          (rec) => String(rec.studentId?._id || rec.studentId) === String(st._id)
        );
        nextDraft[st._id] = {
          status: existing?.status || "present",
          remarks: existing?.remarks || "",
        };
      }
      setDraftMap(nextDraft);
    } catch (err) {
      const msg =
        err.response?.data?.message || "Unable to load saved attendance sheet.";
      setError(msg);
      toast?.error(msg);
    } finally {
      setLoadingSheet(false);
    }
  }, [selectedSubjectId, attendanceDate, selectedPracticalId, students, toast]);

  useEffect(() => {
    loadAttendanceSheet();
  }, [loadAttendanceSheet]);

  const filteredStudents = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return students;
    return students.filter((st) => {
      const name = String(st.name || "").toLowerCase();
      const enrollment = String(st.enrollmentNumber || "").toLowerCase();
      const department = String(st.department || "").toLowerCase();
      return (
        name.includes(query) ||
        enrollment.includes(query) ||
        department.includes(query)
      );
    });
  }, [students, searchTerm]);

  useEffect(() => {
    setStudentPage(1);
  }, [searchTerm, students.length]);

  const totalStudentPages = Math.max(
    1,
    Math.ceil(filteredStudents.length / ATTENDANCE_PAGE_SIZE)
  );
  const safeStudentPage = Math.min(studentPage, totalStudentPages);
  const paginatedStudents = useMemo(() => {
    const start = (safeStudentPage - 1) * ATTENDANCE_PAGE_SIZE;
    return filteredStudents.slice(start, start + ATTENDANCE_PAGE_SIZE);
  }, [filteredStudents, safeStudentPage]);

  const setStudentStatus = (studentId, status) => {
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        status,
        remarks: prev[studentId]?.remarks || "",
      },
    }));
  };

  const setStudentRemarks = (studentId, remarks) => {
    setDraftMap((prev) => ({
      ...prev,
      [studentId]: {
        status: prev[studentId]?.status || "present",
        remarks,
      },
    }));
  };

  const markAllStudents = (status) => {
    setDraftMap((prev) => {
      const updated = { ...prev };
      for (const st of filteredStudents) {
        updated[st._id] = {
          status,
          remarks: updated[st._id]?.remarks || "",
        };
      }
      return updated;
    });
  };

  const summary = useMemo(() => {
    const total = students.length;
    let present = 0;
    let absent = 0;
    let late = 0;

    for (const st of students) {
      const status = draftMap[st._id]?.status || "present";
      if (status === "present") present += 1;
      else if (status === "absent") absent += 1;
      else if (status === "late") late += 1;
    }

    const percentage =
      total > 0 ? Number((((present + late) / total) * 100).toFixed(1)) : 0;

    return { total, present, absent, late, percentage };
  }, [students, draftMap]);

  const alreadySavedCount = savedForSelection.length;

  const submitAttendance = async (allowUpdate = false) => {
    setError("");
    setMessage("");

    if (!selectedSubjectId) {
      const msg = "Please select a subject before marking attendance.";
      setError(msg);
      toast?.warning(msg);
      return;
    }

    if (!/^\d{4}-\d{2}-\d{2}$/.test(attendanceDate)) {
      const msg = "Please select a valid calendar date.";
      setError(msg);
      toast?.warning(msg);
      return;
    }

    if (!students.length) {
      const msg = "No students available to mark attendance.";
      setError(msg);
      toast?.warning(msg);
      return;
    }

    const entries = students.map((st) => ({
      studentId: st._id,
      status: draftMap[st._id]?.status || "present",
      remarks: draftMap[st._id]?.remarks || "",
    }));

    try {
      setSaving(true);
      const res = await api.post("/attendance/mark", {
        subjectId: selectedSubjectId,
        practicalId: selectedPracticalId || null,
        date: attendanceDate,
        entries,
        allowUpdate,
      });

      const okMsg = res.data?.message || "Attendance saved successfully.";
      setMessage(okMsg);
      toast?.success(okMsg);
      await loadAttendanceSheet();
      if (onSaved) {
        await onSaved(res.data);
      }
    } catch (err) {
      if (err.response?.status === 409 && !allowUpdate) {
        const shouldUpdate = window.confirm(
          `${err.response?.data?.message || "Attendance already saved for this date."} Update existing records?`
        );
        if (shouldUpdate) {
          await submitAttendance(true);
          return;
        }
      }
      const errMsg =
        err.response?.data?.message || "Unable to save attendance.";
      setError(errMsg);
      toast?.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <MotionCard id="quick-attendance" className="dashboard-card">
      <div className="section-title-row">
        <div>
          <h2 style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ClipboardCheck size={21} className="section-title-icon" aria-hidden="true" />
            <span>Quick Attendance</span>
          </h2>
          <p className="card-subtitle">
            Mark lab and lecture attendance per subject &amp; calendar date with duplicate protection.
          </p>
        </div>
        <button
          type="button"
          className="view-button"
          onClick={loadAttendanceSheet}
          disabled={loadingSheet}
        >
          <RefreshCw
            size={15}
            className={loadingSheet ? "working-icon-animation" : ""}
            aria-hidden="true"
          />
          <span>{loadingSheet ? "Loading..." : "Refresh Sheet"}</span>
        </button>
      </div>

      {error && <div className="dashboard-error">{error}</div>}
      {message && (
        <div className="dashboard-success">
          <CheckCircle2
            size={17}
            className="success-message-icon success-icon-animation"
            aria-hidden="true"
          />
          <span>{message}</span>
        </div>
      )}

      {/* DATE, SUBJECT & PRACTICAL SELECTORS */}
      <div className="attendance-controls-grid">
        <div className="attendance-control-field">
          <label htmlFor="att-date">Attendance Date</label>
          <input
            id="att-date"
            type="date"
            value={attendanceDate}
            onChange={(e) => setAttendanceDate(e.target.value)}
            required
          />
        </div>

        <div className="attendance-control-field">
          <label htmlFor="att-subject">Subject</label>
          <select
            id="att-subject"
            value={selectedSubjectId}
            onChange={(e) => setSelectedSubjectId(e.target.value)}
            disabled={!subjects.length}
          >
            <option value="">Select Subject</option>
            {subjects.map((sub) => (
              <option key={sub._id} value={sub._id}>
                {sub.name} ({sub.subjectCode})
              </option>
            ))}
          </select>
        </div>

        <div className="attendance-control-field">
          <label htmlFor="att-practical">Practical / Lab Session (Optional)</label>
          <select
            id="att-practical"
            value={selectedPracticalId}
            onChange={(e) => setSelectedPracticalId(e.target.value)}
            disabled={!selectedSubjectId}
          >
            <option value="">General Class / Lecture</option>
            {filteredPracticals.map((p) => (
              <option key={p._id} value={p._id}>
                {p.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* CONTEXT BANNER */}
      <div className="department-info-banner" style={{ marginBottom: 16 }}>
        <div className="department-info-title">
          <CalendarDays size={18} aria-hidden="true" />
          <div>
            <strong>
              {selectedSubject
                ? `${selectedSubject.name} (${selectedSubject.subjectCode})`
                : "Select a Subject"}
              {selectedPractical ? ` · ${selectedPractical.title}` : ""}
            </strong>
            <small>
              Date: {attendanceDate || "Not selected"}
              {selectedSubject?.department ? ` · Department: ${selectedSubject.department}` : ""}
            </small>
          </div>
        </div>
        <span
          className={`status-badge ${
            alreadySavedCount > 0 ? "reviewed" : "pending"
          }`}
        >
          {alreadySavedCount > 0
            ? `Saved (${alreadySavedCount} student${alreadySavedCount === 1 ? "" : "s"})`
            : "Not Saved Yet"}
        </span>
      </div>

      {/* LIVE ATTENDANCE SUMMARY STATS */}
      <div className="quiz-review-summary-grid">
        <div className="quiz-review-stat">
          <small>Total Students</small>
          <strong>{summary.total}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Present</small>
          <strong style={{ color: "#10b981" }}>{summary.present}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Absent</small>
          <strong style={{ color: "#ef4444" }}>{summary.absent}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Late</small>
          <strong style={{ color: "#f59e0b" }}>{summary.late}</strong>
        </div>
        <div className="quiz-review-stat">
          <small>Attendance %</small>
          <strong>{summary.percentage}%</strong>
        </div>
      </div>

      {/* SEARCH & BULK ACTIONS */}
      <div className="filter-toolbar" style={{ marginTop: 12 }}>
        <div className="filter-search-wrap">
          <Search size={15} className="filter-search-icon" aria-hidden="true" />
          <input
            type="search"
            placeholder="Search student name, enrollment, or department..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            aria-label="Filter students for attendance"
          />
        </div>
        <button
          type="button"
          className="view-button"
          onClick={() => markAllStudents("present")}
          disabled={!filteredStudents.length || saving}
        >
          <Check size={14} aria-hidden="true" />
          <span>Mark All Present</span>
        </button>
        <button
          type="button"
          className="cancel-button"
          onClick={() => markAllStudents("absent")}
          disabled={!filteredStudents.length || saving}
        >
          <X size={14} aria-hidden="true" />
          <span>Mark All Absent</span>
        </button>
      </div>

      {!subjects.length ? (
        <p className="empty-state">
          No assigned subjects found. Contact Admin to assign subjects before marking attendance.
        </p>
      ) : students.length === 0 ? (
        <p className="empty-state">
          No students registered yet. Add students first to take attendance.
        </p>
      ) : (
        <>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th style={{ minWidth: 165 }}>Student</th>
                  <th style={{ minWidth: 125 }}>Enrollment</th>
                  <th style={{ minWidth: 110 }}>Department</th>
                  <th style={{ minWidth: 250 }}>Mark Status</th>
                  <th style={{ minWidth: 165 }}>Remarks (Optional)</th>
                </tr>
              </thead>
              <tbody>
                {paginatedStudents.map((st) => {
                  const rowState = draftMap[st._id] || {
                    status: "present",
                    remarks: "",
                  };
                  return (
                    <tr key={st._id}>
                      <td>
                        <strong>{st.name}</strong>
                      </td>
                      <td>{st.enrollmentNumber || "N/A"}</td>
                      <td>{st.department || "N/A"}</td>
                      <td>
                        <div className="attendance-status-group">
                          <button
                            type="button"
                            className={`attendance-pill-btn is-present${
                              rowState.status === "present" ? " active" : ""
                            }`}
                            onClick={() => setStudentStatus(st._id, "present")}
                            aria-pressed={rowState.status === "present"}
                          >
                            <Check size={13} aria-hidden="true" />
                            <span>Present</span>
                          </button>
                          <button
                            type="button"
                            className={`attendance-pill-btn is-absent${
                              rowState.status === "absent" ? " active" : ""
                            }`}
                            onClick={() => setStudentStatus(st._id, "absent")}
                            aria-pressed={rowState.status === "absent"}
                          >
                            <X size={13} aria-hidden="true" />
                            <span>Absent</span>
                          </button>
                          <button
                            type="button"
                            className={`attendance-pill-btn is-late${
                              rowState.status === "late" ? " active" : ""
                            }`}
                            onClick={() => setStudentStatus(st._id, "late")}
                            aria-pressed={rowState.status === "late"}
                          >
                            <Clock3 size={13} aria-hidden="true" />
                            <span>Late</span>
                          </button>
                        </div>
                      </td>
                      <td>
                        <input
                          type="text"
                          placeholder="Optional note"
                          value={rowState.remarks}
                          onChange={(e) => setStudentRemarks(st._id, e.target.value)}
                          maxLength={120}
                          aria-label={`Attendance remarks for ${st.name}`}
                          style={{
                            width: "100%",
                            padding: "7px 10px",
                            borderRadius: 8,
                            border: "1px solid var(--color-border)",
                            background: "var(--color-surface)",
                            color: "var(--color-text)",
                            fontSize: 13,
                          }}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <PaginationControls
            page={safeStudentPage}
            totalPages={totalStudentPages}
            totalItems={filteredStudents.length}
            pageSize={ATTENDANCE_PAGE_SIZE}
            onPageChange={setStudentPage}
            itemLabel="students"
          />

          <div
            className="section-title-row"
            style={{ marginTop: 16, paddingTop: 12, borderTop: "1px solid var(--color-border)" }}
          >
            <small>
              <Users size={13} style={{ verticalAlign: "middle", marginRight: 4 }} />
              One saved record per student, subject, and date ({attendanceDate}).
            </small>
            <button
              type="button"
              className="edit-button"
              onClick={() => submitAttendance(alreadySavedCount > 0)}
              disabled={saving || !selectedSubjectId}
            >
              {saving ? (
                <>
                  <LoaderCircle size={15} className="working-icon-animation" aria-hidden="true" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save size={15} aria-hidden="true" />
                  <span>
                    {alreadySavedCount > 0 ? "Update Attendance" : "Save Attendance"}
                  </span>
                </>
              )}
            </button>
          </div>
        </>
      )}

      {/* ACTUAL SAVED ATTENDANCE RECORDS */}
      <div style={{ marginTop: 22 }}>
        <h3 style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 10 }}>
          <CalendarDays size={18} aria-hidden="true" />
          <span>Saved Attendance Records ({recentRecords.length})</span>
        </h3>

        {recentRecords.length === 0 ? (
          <p className="empty-state">
            No attendance records saved for the selected subject yet.
          </p>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th style={{ minWidth: 105 }}>Date</th>
                  <th style={{ minWidth: 150 }}>Student</th>
                  <th style={{ minWidth: 120 }}>Enrollment</th>
                  <th style={{ minWidth: 150 }}>Subject</th>
                  <th style={{ minWidth: 100 }}>Status</th>
                  <th style={{ minWidth: 140 }}>Session / Remarks</th>
                </tr>
              </thead>
              <tbody>
                {recentRecords.map((rec) => (
                  <tr key={rec._id}>
                    <td>{rec.date}</td>
                    <td>{rec.studentId?.name || "Student"}</td>
                    <td>{rec.studentId?.enrollmentNumber || "N/A"}</td>
                    <td>{rec.subjectId?.name || "N/A"}</td>
                    <td>
                      <span
                        className={`status-badge ${
                          rec.status === "present"
                            ? "reviewed"
                            : rec.status === "absent"
                              ? "danger-badge"
                              : "pending"
                        }`}
                      >
                        {rec.status}
                      </span>
                    </td>
                    <td>
                      {[rec.practicalId?.title, rec.remarks]
                        .filter(Boolean)
                        .join(" · ") || "Regular"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </MotionCard>
  );
};

export default QuickAttendancePanel;
