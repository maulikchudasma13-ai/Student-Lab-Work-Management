import { useEffect } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Login from "./pages/Login";
import AdminDashboard from "./pages/AdminDashboard";
import FacultyDashboard from "./pages/FacultyDashboard";
import StudentDashboard from "./pages/StudentDashboard";
import FacultyQuizzes from "./pages/FacultyQuizzes";
import StudentQuizzes from "./pages/StudentQuizzes";
import CertificateVerification from "./pages/CertificateVerification";
import ProtectedRoute from "./components/ProtectedRoute";
import ScrollAnimations from "./components/ScrollAnimations";
import { useAuth } from "./context/AuthContext";
import "./styles/dashboard.css";
import "./styles/scroll.css";

const HomeRedirect = () => {
  const { user } = useAuth();
  return <Navigate to={user ? `/${user.role}` : "/login"} replace />;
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
        const offset = window.innerWidth < 960 ? -150 : -102;
        window.__slwmLenis.scrollTo(target, { offset, duration: 0.85 });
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
      const savedTheme = localStorage.getItem("slwm-theme") === "dark" ? "dark" : "light";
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
    return () => window.removeEventListener("slwm:focus-section", handleFocusSection);
  }, []);

  return (
    <>
      <ScrollAnimations />
      <Routes>
      <Route path="/" element={<HomeRedirect />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Navigate to="/login" replace />} />
      <Route path="/verify-certificate/:attemptId" element={<CertificateVerification />} />

      <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
        <Route path="/admin" element={<AdminDashboard />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["faculty"]} />}>
        <Route path="/faculty" element={<FacultyDashboard />} />
        <Route path="/faculty/quizzes" element={<FacultyQuizzes />} />
      </Route>

      <Route element={<ProtectedRoute allowedRoles={["student"]} />}>
        <Route path="/student" element={<StudentDashboard />} />
        <Route path="/student/quizzes" element={<StudentQuizzes />} />
      </Route>

      <Route path="/unauthorized" element={<Unauthorized />} />
      <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </>
  );
}

export default App;
