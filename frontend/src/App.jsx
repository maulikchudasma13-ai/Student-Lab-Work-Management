import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { MotionConfig } from "motion/react";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollAnimations from "./components/ScrollAnimations";
import { useAuth } from "./context/AuthContext";

const Login = lazy(() => import("./pages/Login"));
const AdminDashboard = lazy(() => import("./pages/AdminDashboard"));
const FacultyDashboard = lazy(() => import("./pages/FacultyDashboard"));
const StudentDashboard = lazy(() => import("./pages/StudentDashboard"));
const FacultyQuizzes = lazy(() => import("./pages/FacultyQuizzes"));
const StudentQuizzes = lazy(() => import("./pages/StudentQuizzes"));
const StudentLearning = lazy(() => import("./pages/StudentLearning"));
const StudentFeedbackForm = lazy(() => import("./pages/StudentFeedbackForm"));
const AIStudyAssistant = lazy(() => import("./pages/AIStudyAssistant"));
const CertificateVerification = lazy(() =>
  import("./pages/CertificateVerification")
);
const ProfilePage = lazy(() => import("./pages/ProfilePage"));

const PageLoader = () => (
  <div
    className="dashboard-page"
    style={{
      minHeight: "100dvh",
      display: "grid",
      placeItems: "center",
      padding: "24px",
    }}
  >
    <div className="dashboard-card" style={{ padding: "24px 32px", textAlign: "center" }}>
      <p style={{ margin: 0, fontWeight: 600 }}>Loading workspace...</p>
    </div>
  </div>
);

const VALID_ROLES = new Set(["admin", "faculty", "student"]);

const HomeRedirect = () => {
  const { user } = useAuth();
  const safeRole = VALID_ROLES.has(user?.role) ? user.role : null;
  return <Navigate to={safeRole ? `/${safeRole}` : "/login"} replace />;
};

const Unauthorized = () => (
  <div className="unauthorized-page">
    <h1>403 - Access Denied</h1>
    <p>You are not authorized to access this page.</p>
    <a href="/">Go to Dashboard</a>
  </div>
);

const focusSectionById = (sectionId) => {
  if (!sectionId) return;
  const cleanId = sectionId.replace(/^#/, "");
  let attempts = 0;

  const tryScroll = () => {
    const target = document.getElementById(cleanId);
    if (target) {
      if (window.__slwmLenis) {
        const offset = window.innerWidth < 960 ? -120 : -88;
        window.__slwmLenis.scrollTo(target, { offset, duration: 0.8 });
      } else {
        target.scrollIntoView({ behavior: "smooth", block: "start" });
      }
      target.classList.remove("notification-target-highlight");
      void target.offsetWidth;
      target.classList.add("notification-target-highlight");
      window.setTimeout(() => {
        target.classList.remove("notification-target-highlight");
      }, 2200);
      return;
    }
    attempts += 1;
    if (attempts < 8) {
      window.setTimeout(tryScroll, 120);
    }
  };

  window.setTimeout(tryScroll, 60);
};

function App() {
  const location = useLocation();

  useEffect(() => {
    try {
      const savedTheme =
        localStorage.getItem("slwm-theme") === "dark" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", savedTheme);
    } catch {
      document.documentElement.setAttribute("data-theme", "light");
    }
  }, []);

  useEffect(() => {
    if (location.hash) {
      focusSectionById(location.hash);
    }
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const handleFocusSection = (event) => {
      if (event.detail?.id) {
        focusSectionById(event.detail.id);
      }
    };
    window.addEventListener("slwm:focus-section", handleFocusSection);
    return () =>
      window.removeEventListener("slwm:focus-section", handleFocusSection);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <ScrollAnimations />
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/" element={<HomeRedirect />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Navigate to="/login" replace />} />
          <Route
            path="/verify-certificate/:attemptId"
            element={<CertificateVerification />}
          />

          <Route element={<ProtectedRoute allowedRoles={["admin", "faculty", "student"]} />}>
            <Route path="/profile" element={<ProfilePage />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["faculty"]} />}>
            <Route path="/faculty" element={<FacultyDashboard />} />
            <Route path="/faculty/quizzes" element={<FacultyQuizzes />} />
            <Route path="/faculty/assistant" element={<AIStudyAssistant />} />
          </Route>

          <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
            <Route path="/student" element={<StudentDashboard />} />
            <Route path="/student/learning" element={<StudentLearning />} />
            <Route path="/student/learning/:syllabusId" element={<StudentLearning />} />
            <Route path="/student/feedback/:feedbackFormId" element={<StudentFeedbackForm />} />
            <Route path="/student/quizzes" element={<StudentQuizzes />} />
            <Route path="/student/assistant" element={<AIStudyAssistant />} />
          </Route>

          <Route path="/unauthorized" element={<Unauthorized />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </MotionConfig>
  );
}

export default App;
