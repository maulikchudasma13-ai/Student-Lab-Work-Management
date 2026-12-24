import { motion } from "motion/react";
import siteLogo from "../assets/site-logo.webp";
import ThemeToggle from "./ThemeToggle";

const AuthLayout = ({
  heading = "Welcome back",
  subtitle = "Sign in to your account",
  children,
  footerContent,
}) => {
  return (
    <div className="auth-page">
      <div className="auth-glass-stage">
        <motion.main
          className="auth-glass-card"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="auth-top-bar">
            <div className="auth-brand-header">
              <span className="auth-logo-mark" aria-hidden="true">
                <img
                  src={siteLogo}
                  alt=""
                  width="28"
                  height="28"
                  decoding="async"
                  className="brand-logo-img"
                />
              </span>
              <span className="auth-logo-wordmark">
                Student Lab <strong>Management System</strong>
              </span>
            </div>
            <ThemeToggle />
          </div>

          <div className="auth-heading-block">
            <h1>{heading}</h1>
            {subtitle && <p className="auth-subtitle">{subtitle}</p>}
          </div>

          {children}

          {footerContent}
        </motion.main>
      </div>
    </div>
  );
};

export default AuthLayout;
