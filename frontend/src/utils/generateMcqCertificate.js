import { jsPDF } from "jspdf";
import QRCode from "qrcode";

const safe = (value, fallback = "N/A") =>
  value === undefined || value === null || value === "" ? fallback : String(value);

export const generateMcqCertificate = async (attempt = {}) => {
  const attemptId = attempt.attemptId || attempt._id;
  if (!attemptId) throw new Error("A valid quiz attempt ID is required to create the certificate.");

  const publicBase = (import.meta.env.VITE_PUBLIC_APP_URL || window.location.origin).replace(/\/$/, "");
  const verifyUrl = `${publicBase}/verify-certificate/${encodeURIComponent(attemptId)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { width: 320, margin: 1, errorCorrectionLevel: "H" });

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  const navy = [20, 39, 73];
  const gold = [190, 151, 70];
  const studentName = safe(attempt.studentName, "Student");
  const quizTitle = safe(attempt.quizTitle, "MCQ Assessment");
  const enrollment = safe(attempt.enrollmentNo, "N/A");
  const score = safe(attempt.score, "0");
  const total = safe(attempt.totalMarks, "0");
  const percent = safe(attempt.percentage, total !== "0" ? ((Number(score) / Number(total)) * 100).toFixed(2) : "0") + "%";
  const certificateId = `MCQ-${String(attemptId).slice(-8).toUpperCase()}`;
  const dateValue = attempt.submittedAt ? new Date(attempt.submittedAt) : new Date();
  const dateText = Number.isNaN(dateValue.getTime()) ? "N/A" : dateValue.toLocaleDateString();

  doc.setFillColor(250, 249, 245);
  doc.rect(0, 0, width, height, "F");
  doc.setDrawColor(...navy);
  doc.setLineWidth(1.6);
  doc.rect(8, 8, width - 16, height - 16);
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.7);
  doc.rect(12, 12, width - 24, height - 24);

  doc.setTextColor(...navy);
  doc.setFont("times", "bold");
  doc.setFontSize(29);
  doc.text("CERTIFICATE OF ACHIEVEMENT", width / 2, 42, { align: "center" });
  doc.setDrawColor(...gold);
  doc.setLineWidth(0.9);
  doc.line(55, 51, width - 55, 51);

  doc.setTextColor(80, 88, 102);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(13);
  doc.text("This certificate is proudly presented to", width / 2, 68, { align: "center" });

  doc.setTextColor(...navy);
  doc.setFont("times", "bold");
  doc.setFontSize(27);
  doc.text(studentName, width / 2, 86, { align: "center", maxWidth: 210 });

  doc.setDrawColor(...gold);
  doc.line(80, 93, width - 80, 93);
  doc.setTextColor(65, 72, 85);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.text("has successfully completed the online MCQ assessment", width / 2, 107, { align: "center" });
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.setTextColor(...navy);
  doc.text(quizTitle, width / 2, 119, { align: "center", maxWidth: 210 });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(12);
  doc.setTextColor(65, 72, 85);
  doc.text(`Enrollment No.: ${enrollment}`, 45, 143);
  doc.text(`Score: ${score} / ${total}`, 45, 154);
  doc.text(`Percentage: ${percent}`, 45, 165);
  doc.text(`Date of Completion: ${dateText}`, 45, 176);

  doc.addImage(qrDataUrl, "PNG", width - 62, 133, 32, 32);
  doc.setFontSize(8);
  doc.text("Scan to verify certificate", width - 46, 170, { align: "center" });
  doc.setFontSize(9);
  doc.text(`Certificate ID: ${certificateId}`, width - 46, 181, { align: "center" });

  doc.setTextColor(...navy);
  doc.setFont("times", "italic");
  doc.setFontSize(16);
  doc.text("Mr. Maulik", width - 82, 173, { align: "center" });
  doc.setDrawColor(...gold);
  doc.line(width - 106, 177, width - 58, 177);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text("Authorized Signature", width - 82, 184, { align: "center" });

  doc.save(`${studentName.replace(/[^a-z0-9-_]/gi, "_")}_MCQ_Certificate.pdf`);
};

export default generateMcqCertificate;
