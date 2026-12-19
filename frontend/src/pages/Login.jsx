import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  CheckCircle2,
  LoaderCircle,
  X,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import AuthLayout from "../components/AuthLayout";
import "../styles/auth.css";

const VALID_ROLES = new Set(["admin", "faculty", "student"]);
const REMEMBERED_EMAIL_KEY = "slwm-remembered-email";

const getInitialRememberedEmail = () => {
  try {
    return localStorage.getItem(REMEMBERED_EMAIL_KEY) || "";
  } catch {
    return "";
  }
};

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

  const initialSavedEmail = getInitialRememberedEmail();

  const [form, setForm] = useState({
    email: initialSavedEmail,
    password: "",
  });

  const [rememberMe, setRememberMe] = useState(Boolean(initialSavedEmail));
  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [loading, setLoading] = useState(false);

  if (user && VALID_ROLES.has(user.role)) {
    return (
      <Navigate to={resolvePostLoginRoute(user, location.state?.from)} replace />
    );
  }

  const updateField = (field, value) => {
    if (error) setError("");
    if (success) setSuccess("");
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const cleanEmail = form.email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setSuccess("");
      setError("Please enter a valid email address.");
      return;
    }

    if (!form.password || !form.password.trim()) {
      setSuccess("");
      setError("Please enter your password.");
      return;
    }

    setError("");
    setSuccess("");
    setLoading(true);

    try {
      try {
        if (rememberMe) {
          localStorage.setItem(REMEMBERED_EMAIL_KEY, cleanEmail);
        } else {
          localStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
      } catch {
        // Ignore storage write errors in restricted browsing modes.
      }

      const signedInUser = await login({
        email: cleanEmail,
        password: form.password,
      });
      const greeting = `Welcome back, ${signedInUser?.name || "User"}!`;
      setSuccess(`Login successful. ${greeting}`);
      toast?.success(`Login successful. ${greeting}`);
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
      heading="Welcome back"
      subtitle="Sign in to your account (Admin, Faculty, Student)"
      footerContent={
        <div className="auth-card-footer">
          <span>New here?</span>
          <button
            type="button"
            className="auth-footer-link-btn"
            aria-expanded={showHelp}
            onClick={() => setShowHelp((prev) => !prev)}
          >
            Request lab account access
          </button>
        </div>
      }
    >
      <form onSubmit={handleSubmit} className="auth-form" noValidate>
        <div className="auth-input-group">
          <label htmlFor="login-email">Email address</label>
          <div className="auth-input-wrapper">
            <Mail size={17} className="auth-input-icon" aria-hidden="true" />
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
            <Lock size={17} className="auth-input-icon" aria-hidden="true" />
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
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <div className="auth-form-utility">
          <label htmlFor="login-remember" className="auth-remember-check">
            <input
              id="login-remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              disabled={loading}
            />
            <span>Remember me</span>
          </label>

          <button
            type="button"
            className="auth-help-toggle"
            aria-expanded={showHelp}
            onClick={() => setShowHelp((prev) => !prev)}
          >
            Forgot password?
          </button>
        </div>

        {/* Fixed-height status slot keeps card height 100% locked during errors/success */}
        <div className="auth-status-slot" aria-live="polite">
          {error ? (
            <div className="auth-error" role="alert">
              <AlertCircle size={16} aria-hidden="true" />
              <span>{error}</span>
            </div>
          ) : success ? (
            <div className="auth-success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              <span>{success}</span>
            </div>
          ) : null}
        </div>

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
            <span>Sign in</span>
          )}
        </button>
      </form>

      {showHelp && (
        <div className="auth-help-popover" role="note">
          <div className="auth-help-popover-head">
            <strong>Account &amp; Password Help</strong>
            <button
              type="button"
              className="auth-help-close"
              onClick={() => setShowHelp(false)}
              aria-label="Close help"
            >
              <X size={15} aria-hidden="true" />
            </button>
          </div>
          <p>
            Self-registration is disabled for security. Student login accounts
            are created by Admin or Faculty, and Faculty accounts are created by
            Admin. Contact your department administrator to issue or reset your
            credentials.
          </p>
        </div>
      )}
    </AuthLayout>
  );
};

export default Login;
