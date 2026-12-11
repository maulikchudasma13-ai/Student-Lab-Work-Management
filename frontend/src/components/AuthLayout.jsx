import {
  Award,
  BookOpen,
  ClipboardCheck,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { motion } from "motion/react";
import siteLogo from "../assets/site-logo.png";
import ThemeToggle from "./ThemeToggle";

const SHOWCASE_HIGHLIGHTS = [
  {
    icon: FileCheck2,
    badge: "Practical Management",
    text: "Submit practical PDFs and output screenshots effortlessly with structured faculty marks and feedback.",
  },
  {
    icon: ClipboardCheck,
    badge: "Online MCQ Examinations",
    text: "Attempt timed assessments with automatic answer saving, countdown timers, and instant analytics.",
  },
  {
    icon: Sparkles,
    badge: "AI Study Assistant",
    text: "Learn coding step-by-step and summarize uploaded study PDFs in English, Gujarati, or Hindi.",
  },
  {
    icon: Award,
    badge: "QR-Verified Certificates",
    text: "Download official completion certificates with tamper-evident QR verification anytime.",
  },
];

const AuthLayout = ({
  heading,
  subtitle,
  showRoleChips = false,
  children,
  bottomStrip,
}) => {
  return (
    <div className="auth-page">
      <motion.div
        className="auth-shell"
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
      >
        {/* LEFT BRAND & FEATURE SHOWCASE PANEL (NO HERO PHOTO) */}
        <aside className="auth-visual-panel" aria-label="System Highlights">
          <div className="auth-visual-glow" aria-hidden="true" />

          <div className="auth-showcase-top">
            <div className="auth-visual-badge">
              <span className="auth-visual-dot" />
              <span>Academic Lab &amp; MCQ Portal</span>
            </div>

            <div className="auth-showcase-header">
              <h2>Unified Laboratory &amp; Assessment Workspace</h2>
              <p>
                Manage practicals, timed MCQ examinations, faculty grading, QR
                certificates, and guided study workflows in one place.
              </p>
            </div>
          </div>

          <div className="auth-feature-list">
            {SHOWCASE_HIGHLIGHTS.map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.badge} className="auth-feature-item">
                  <span className="auth-feature-icon" aria-hidden="true">
                    <Icon size={17} />
                  </span>
                  <div className="auth-feature-copy">
                    <strong>{item.badge}</strong>
                    <p>{item.text}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* RIGHT FORM PANEL */}
        <main className="auth-form-panel">
          <div className="auth-top-bar">
            <ThemeToggle />
          </div>

          <div className="auth-form-inner">
            <div className="auth-brand-header">
              <span className="auth-logo-mark" aria-hidden="true">
                <img src={siteLogo} alt="" className="brand-logo-img" />
              </span>
              <span className="auth-logo-wordmark">
                Student Lab <strong>Management</strong>
              </span>
            </div>

            <div className="auth-heading-block">
              <h1>{heading}</h1>
              <p className="auth-subtitle">{subtitle}</p>
            </div>

            {children}

            {showRoleChips && (
              <>
                <div className="auth-divider" aria-hidden="true">
                  <span>Role-Based Academic Access</span>
                </div>

                <div className="auth-role-chips" aria-label="Supported user roles">
                  <span className="auth-role-chip" title="Admin Dashboard & Analytics">
                    <ShieldCheck size={15} />
                    <span>Admin</span>
                  </span>
                  <span className="auth-role-chip" title="Faculty Grading & MCQ Creation">
                    <BookOpen size={15} />
                    <span>Faculty</span>
                  </span>
                  <span className="auth-role-chip" title="Student Submissions & MCQ Exams">
                    <GraduationCap size={15} />
                    <span>Student</span>
                  </span>
                </div>
              </>
            )}

            {bottomStrip}
          </div>
        </main>
      </motion.div>
    </div>
  );
};

export default AuthLayout;
