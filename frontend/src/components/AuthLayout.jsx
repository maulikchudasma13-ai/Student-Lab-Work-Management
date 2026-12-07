import { useEffect, useState } from "react";
import { ShieldCheck, BookOpen, GraduationCap } from "lucide-react";
import authHeroWebp from "../assets/backgrounds/auth-hero.webp";
import authHeroJpg from "../assets/auth-hero.jpg";
import ThemeToggle from "./ThemeToggle";

const SHOWCASE_SLIDES = [
  {
    badge: "Practical Management",
    text: "Submit practical PDFs and lab output screenshots effortlessly while receiving structured faculty marks and feedback in real time.",
  },
  {
    badge: "Online MCQ Examinations",
    text: "Attempt timed MCQ assessments with automatic answer saving, live countdown timers, resume support, and instant score analytics.",
  },
  {
    badge: "AI Study Assistant",
    text: "Learn MERN, Python, DBMS/SQL, PL/SQL, Java, and Data Structures step-by-step and summarize uploaded study PDFs in English, Gujarati, or Hindi.",
  },
  {
    badge: "QR-Verified Certificates",
    text: "Download official completion certificates equipped with tamper-evident QR codes for instant online verification anywhere.",
  },
];

/**
 * Shared split-screen layout for the authentication page,
 * pairing a visual campus showcase panel with a clean centered form panel.
 */
const AuthLayout = ({
  heading,
  subtitle,
  showRoleChips = false,
  children,
  bottomStrip,
}) => {
  const [activeSlide, setActiveSlide] = useState(0);
  const [heroSrc, setHeroSrc] = useState(authHeroWebp);

  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (prefersReducedMotion) return undefined;

    const timer = window.setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % SHOWCASE_SLIDES.length);
    }, 5200);

    return () => window.clearInterval(timer);
  }, []);

  const currentSlide = SHOWCASE_SLIDES[activeSlide];

  return (
    <div className="auth-page">
      <div className="auth-shell">
        {/* LEFT SHOWCASE PANEL */}
        <aside className="auth-visual-panel" aria-label="System Highlights">
          <img
            src={heroSrc}
            alt="University student working on laboratory coursework on a laptop"
            className="auth-hero-image"
            onError={() => {
              if (heroSrc !== authHeroJpg) setHeroSrc(authHeroJpg);
            }}
          />
          <div className="auth-visual-scrim" aria-hidden="true" />

          <div className="auth-visual-badge">
            <span className="auth-visual-dot" />
            <span>Academic Lab &amp; MCQ Portal</span>
          </div>

          <div className="auth-glass-card">
            <div className="auth-glass-brand">
              <span className="auth-glass-mark">SL</span>
              <div className="auth-glass-brand-text">
                <strong>Student Lab</strong>
                <span>Work Management</span>
              </div>
              <span className="auth-glass-tag">{currentSlide.badge}</span>
            </div>

            <p className="auth-glass-copy">{currentSlide.text}</p>

            <div
              className="auth-carousel-dots"
              role="tablist"
              aria-label="Portal highlights"
            >
              {SHOWCASE_SLIDES.map((slide, index) => (
                <button
                  key={slide.badge}
                  type="button"
                  role="tab"
                  aria-selected={activeSlide === index}
                  aria-label={`View highlight: ${slide.badge}`}
                  className={`auth-carousel-dot${
                    activeSlide === index ? " is-active" : ""
                  }`}
                  onClick={() => setActiveSlide(index)}
                />
              ))}
            </div>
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
                SL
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
      </div>
    </div>
  );
};

export default AuthLayout;
