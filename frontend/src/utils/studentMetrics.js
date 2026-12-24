/**
 * Aggregates real practical marks, MCQ scores, and attendance records per student ID
 * for 3D flip student cards without duplicating metric logic across dashboards.
 */
export const buildStudentMetricsMap = ({
  submissions = [],
  quizAttempts = [],
  attendanceRecords = [],
}) => {
  const stats = new Map();

  const ensureEntry = (rawId) => {
    const id = String(rawId || "").trim();
    if (!id) return null;
    if (!stats.has(id)) {
      stats.set(id, {
        practicalTotal: 0,
        practicalReviewed: 0,
        mcqPctTotal: 0,
        mcqCount: 0,
        attPresentOrLate: 0,
        attTotal: 0,
      });
    }
    return stats.get(id);
  };

  for (const sub of submissions) {
    const sid = sub?.studentId?._id || sub?.studentId;
    const entry = ensureEntry(sid);
    if (!entry) continue;
    if (
      String(sub?.status || "").toLowerCase() === "reviewed" &&
      sub?.marks !== undefined &&
      sub?.marks !== null &&
      Number.isFinite(Number(sub.marks))
    ) {
      entry.practicalTotal += Number(sub.marks);
      entry.practicalReviewed += 1;
    }
  }

  for (const attempt of quizAttempts) {
    const status = String(attempt?.status || "").toLowerCase();
    if (status !== "submitted" && status !== "auto_submitted") continue;
    const sid = attempt?.studentId?._id || attempt?.studentId;
    const entry = ensureEntry(sid);
    if (!entry) continue;

    let pct = Number(attempt?.percentage);
    if (!Number.isFinite(pct)) {
      const total = Number(attempt?.totalMarks || 0);
      pct = total > 0 ? (Number(attempt?.score || 0) / total) * 100 : 0;
    }
    entry.mcqPctTotal += pct;
    entry.mcqCount += 1;
  }

  for (const rec of attendanceRecords) {
    const sid = rec?.studentId?._id || rec?.studentId;
    const entry = ensureEntry(sid);
    if (!entry) continue;
    entry.attTotal += 1;
    const st = String(rec?.status || "").toLowerCase();
    if (st === "present" || st === "late") {
      entry.attPresentOrLate += 1;
    }
  }

  const formattedMap = new Map();
  for (const [id, entry] of stats.entries()) {
    const practicalText =
      entry.practicalReviewed > 0
        ? `Avg ${(entry.practicalTotal / entry.practicalReviewed).toFixed(1)} marks`
        : "No reviewed labs";
    const mcqText =
      entry.mcqCount > 0
        ? `MCQ ${(entry.mcqPctTotal / entry.mcqCount).toFixed(1)}% (${entry.mcqCount})`
        : "No MCQ scores";
    const attPct =
      entry.attTotal > 0
        ? `${((entry.attPresentOrLate / entry.attTotal) * 100).toFixed(1)}%`
        : "0%";
    const attendanceDetail = `${entry.attPresentOrLate}/${entry.attTotal} sessions`;

    formattedMap.set(id, {
      practicalText,
      mcqText,
      attendancePctText: attPct,
      attendanceDetail,
    });
  }

  return formattedMap;
};
