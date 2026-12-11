import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
  LoaderCircle,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/AuthLayout";
import "../styles/auth.css";

const VALID_ROLES = new Set(["admin", "faculty", "student"]);

const resolvePostLoginRoute = (user, fromLocation) => {
  const fallback = `/${user.role}`;
  const requestedPath = fromLocation?.pathname || "";
  if (!requestedPath) return fallback;

  const isRoleAllowedPath =
    requestedPath === "/profile" ||
    requestedPath.startsWith(`/${user.role}`);

  if (!isRoleAllowedPath) return fallback;
  return `${requestedPath}${fromLocation?.search || ""}${fromLocation?.hash || ""}`;
};

const Login = () => {
  const { user, login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (user && VALID_ROLES.has(user.role)) {
    return (
      <Navigate to={resolvePostLoginRoute(user, location.state?.from)} replace />
    );
  }

  const updateField = (field, value) => {
    if (error) setError("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = form.email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError("Please enter a valid email address.");
      return;
    }

    if (!form.password || !form.password.trim()) {
      setError("Please enter your password.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const signedInUser = await login({
        email: cleanEmail,
        password: form.password,
      });
      toast?.success(
        `Login successful. Welcome back, ${signedInUser?.name || "User"}!`
      );
      navigate(resolvePostLoginRoute(signedInUser, location.state?.from), {
        replace: true,
      });
    } catch (err) {
      const msg =
        err.response?.data?.message ||
        err.message ||
        "Invalid email or password";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      heading="Welcome Back"
      subtitle="Please enter credentials issued by Admin or Faculty"
      showRoleChips
      bottomStrip={
        <div className="auth-bottom-strip">
          <div className="auth-strip-content">
            <span className="auth-strip-icon" aria-hidden="true">
              <ShieldCheck size={18} />
            </span>
            <span>
              Student &amp; Faculty login accounts are created by Admin or
              Faculty.
            </span>
          </div>
        </div>
      }
    >
      {error && (
        <div className="auth-error" role="alert">
          <AlertCircle size={17} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <div className="auth-input-group">
          <label htmlFor="login-email">Email</label>
          <div className="auth-input-wrapper">
            <Mail size={18} className="auth-input-icon" aria-hidden="true" />
            <input
              id="login-email"
              type="email"
              placeholder="name@university.edu"
              autoComplete="email"
              value={form.email}
              onChange={(e) => updateField("email", e.target.value)}
              disabled={loading}
              required
            />
          </div>
        </div>

        <div className="auth-input-group">
          <label htmlFor="login-password">Password</label>
          <div className="auth-input-wrapper">
            <Lock size={18} className="auth-input-icon" aria-hidden="true" />
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter your password"
              autoComplete="current-password"
              value={form.password}
              onChange={(e) => updateField("password", e.target.value)}
              disabled={loading}
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
              disabled={loading}
              aria-label={showPassword ? "Hide password" : "Show password"}
              title={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <div className="auth-form-meta">
          <button
            type="button"
            className="auth-help-toggle"
            aria-expanded={showHelp}
            onClick={() => setShowHelp((prev) => !prev)}
          >
            <HelpCircle size={14} aria-hidden="true" />
            <span>Need login help?</span>
          </button>
        </div>

        {showHelp && (
          <div className="auth-help-box" role="note">
            Self-registration is disabled. Student accounts are created by your
            Admin or Faculty, and Faculty accounts are provisioned by Admin.
            Contact your college administrator or faculty member for credentials.
          </div>
        )}

        <button type="submit" className="auth-submit-btn" disabled={loading}>
          {loading ? (
            <>
              <LoaderCircle
                size={17}
                className="working-icon-animation"
                aria-hidden="true"
              />
              <span>Signing in...</span>
            </>
          ) : (
            <span>Login</span>
          )}
        </button>
      </form>
    </AuthLayout>
  );
};

export default Login;
