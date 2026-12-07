import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { BadgeCheck, CheckCircle2, XCircle, LoaderCircle } from "lucide-react";
import api from "../api/axios";
import heroAdminImg from "../assets/backgrounds/hero-admin.webp";

const formatDate = (value) => {
  if (!value) return "N/A";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "N/A" : date.toLocaleString();
};

export default function CertificateVerification() {
  const { attemptId } = useParams();
  const [loading, setLoading] = useState(true);
  const [certificate, setCertificate] = useState(null);
  const [valid, setValid] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const verify = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await api.get(`/quizzes/certificates/verify/${attemptId}`);
        if (!active) return;
        setValid(Boolean(response.data?.valid));
        setCertificate(response.data?.certificate || null);
        if (!response.data?.valid) setError(response.data?.message || "Certificate could not be verified.");
      } catch (err) {
        if (!active) return;
        setValid(false);
        setCertificate(null);
        setError(err.response?.data?.message || "Unable to verify this certificate.");
      } finally {
        if (active) setLoading(false);
      }
    };
    verify();
    return () => { active = false; };
  }, [attemptId]);

  return (
    <main className="certificate-verification-page">
      <img
        src={heroAdminImg}
        alt=""
        aria-hidden="true"
        className="certificate-verification-bg"
      />
      <section className="certificate-verification-card">
        <div className="certificate-verification-brand"><span>SL</span> Student Lab Work Management</div>
        {loading ? (
          <div className="certificate-verification-state">
            <LoaderCircle className="certificate-spin" size={38} />
            <h1>Verifying certificate…</h1>
            <p>Please wait while we check the official record.</p>
          </div>
        ) : valid && certificate ? (
          <>
            <div className="certificate-valid-icon"><CheckCircle2 size={48} /></div>
            <h1>Valid Certificate</h1>
            <p className="certificate-verification-subtitle">This certificate matches an official quiz attempt.</p>
            <div className="certificate-verification-details">
              <div><span>Certificate ID</span><strong>{certificate.certificateId || "N/A"}</strong></div>
              <div><span>Student</span><strong>{certificate.studentName || "N/A"}</strong></div>
              <div><span>Quiz</span><strong>{certificate.quizTitle || "N/A"}</strong></div>
              <div><span>Subject</span><strong>{certificate.subjectName || "N/A"}</strong></div>
              <div><span>Faculty</span><strong>{certificate.facultyName || "N/A"}</strong></div>
              <div><span>Score</span><strong>{certificate.score ?? 0} / {certificate.totalMarks ?? 0}</strong></div>
              <div><span>Percentage</span><strong>{certificate.percentage ?? 0}%</strong></div>
              <div><span>Submitted</span><strong>{formatDate(certificate.submittedAt)}</strong></div>
            </div>
          </>
        ) : (
          <div className="certificate-verification-state certificate-invalid">
            <XCircle size={48} />
            <h1>Certificate Not Valid</h1>
            <p>{error || "No valid submitted attempt was found for this certificate."}</p>
          </div>
        )}
        <div className="certificate-verification-footer">
          <BadgeCheck size={16} /> Official online certificate verification
        </div>
        <Link to="/login" className="certificate-verification-link">Go to Login</Link>
      </section>
    </main>
  );
}
