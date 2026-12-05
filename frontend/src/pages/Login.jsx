import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Mail,
  Lock,
  Eye,
  EyeOff,
  AlertCircle,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import AuthLayout from "../components/AuthLayout";
import "../styles/auth.css";

const Login = () => {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [form, setForm] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const user = await login(form);
      navigate(`/${user.role}`, { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Invalid email or password");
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

      <form onSubmit={handleSubmit} className="auth-form">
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
              onChange={(e) => setForm({ ...form, email: e.target.value })}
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
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
            <button
              type="button"
              className="auth-password-toggle"
              onClick={() => setShowPassword((prev) => !prev)}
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
          {loading ? "Signing in..." : "Login"}
        </button>
      </form>
    </AuthLayout>
  );
};

export default Login;
