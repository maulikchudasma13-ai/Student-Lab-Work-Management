import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BarChart3,
  BookOpen,
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  Sparkles,
  User as UserIcon,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import ThemeToggle from "./ThemeToggle";
import NotificationBell from "./NotificationBell";
import ProfileSettingsModal from "./ProfileSettingsModal";
import UserAvatar from "./UserAvatar";
import siteLogo from "../assets/site-logo.webp";

const NAVIGATION = {
  admin: [
    { label: "Overview", href: "#dashboard-overview", Icon: LayoutDashboard },
    { label: "Analytics", href: "#analytics-overview", Icon: BarChart3 },
    { label: "Subjects", href: "#subject-management", Icon: BookOpen },
  ],
  faculty: [
    { label: "Dashboard", to: "/faculty", end: true, Icon: LayoutDashboard },
    { label: "MCQ Tests", to: "/faculty/quizzes", Icon: ClipboardList },
    { label: "AI Assistant", to: "/faculty/assistant", Icon: Sparkles },
  ],
  student: [
    { label: "Dashboard", to: "/student", end: true, Icon: LayoutDashboard },
    { label: "Start Learning", to: "/student/learning", Icon: BookOpen },
    { label: "MCQ Tests", to: "/student/quizzes", Icon: ClipboardList },
    { label: "AI Assistant", to: "/student/assistant", Icon: Sparkles },
  ],
};

/**
 * Sticky frosted-glass dashboard navbar with role-based navigation,
 * scroll progress bar, notification bell, theme toggle, and user profile dropdown.
 */
const Navbar = ({
  role = "student",
  title = "Student Lab Management",
  subtitle = "Dashboard",
  user,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const profileMenuRef = useRef(null);
  const navSentinelRef = useRef(null);
  const progressBarRef = useRef(null);
  const prefersReducedMotion = useReducedMotion();
  const location = useLocation();
  const navigate = useNavigate();
  const normalizedRole = String(role || user?.role || "student").toLowerCase();
  const items = NAVIGATION[normalizedRole] || NAVIGATION.student;

  useEffect(() => {
    setMenuOpen(false);
    setProfileMenuOpen(false);
  }, [location.pathname, location.hash]);

  useEffect(() => {
    const sentinel = navSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setScrolled(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [location.pathname]);

  useEffect(() => {
    const bar = progressBarRef.current;
    if (!bar || prefersReducedMotion) return undefined;

    let rafId = 0;
    const syncProgress = () => {
      rafId = 0;
      const docEl = document.documentElement;
      const maxScroll = Math.max(0, docEl.scrollHeight - window.innerHeight);
      const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, window.scrollY / maxScroll)) : 0;
      bar.style.transform = `scaleX(${ratio})`;
    };

    const scheduleSync = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(syncProgress);
    };

    syncProgress();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync, { passive: true });

    return () => {
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [location.pathname, prefersReducedMotion]);

  useEffect(() => {
    const closeOutside = (e) => {
      if (profileMenuRef.current && !profileMenuRef.current.contains(e.target)) {
        setProfileMenuOpen(false);
      }
    };
    const closeEscape = (e) => {
      if (e.key === "Escape") {
        setProfileMenuOpen(false);
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", closeOutside);
    document.addEventListener("keydown", closeEscape);
    return () => {
      document.removeEventListener("mousedown", closeOutside);
      document.removeEventListener("keydown", closeEscape);
    };
  }, []);

  const closeMenu = () => setMenuOpen(false);

  const handleAnchorClick = (event, href) => {
    closeMenu();
    const targetId = href.replace(/^#/, "");
    const targetEl = document.getElementById(targetId);

    if (targetEl) {
      event.preventDefault();
      window.history.replaceState(null, "", href);
      targetEl.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const displayName = user?.name || "User";

  return (
    <>
      <span
        ref={navSentinelRef}
        className="slwm-nav-scroll-sentinel"
        aria-hidden="true"
      />
      <motion.header
        className={`dashboard-header role-${normalizedRole}${menuOpen ? " menu-open" : ""}${
          scrolled ? " navbar-scrolled" : ""
        }`}
        data-role={normalizedRole}
        initial={prefersReducedMotion ? false : { opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      >
        <div className="dashboard-brand">
          <span className="dashboard-brand-mark" aria-hidden="true">
            <img
              src={siteLogo}
              alt=""
              width="34"
              height="34"
              decoding="async"
              className="brand-logo-img"
            />
          </span>
          <div className="dashboard-brand-copy">
            <h2>{title}</h2>
            <p>{subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          className="mobile-menu-toggle"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="dashboard-mobile-navigation"
          title={menuOpen ? "Close menu" : "Open navigation menu"}
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X size={18} /> : <Menu size={18} />}
          <span>{menuOpen ? "Close" : "Menu"}</span>
        </button>

        <nav className="dashboard-nav" aria-label="Primary navigation">
          {items.map((item) => {
            const Icon = item.Icon;
            if (item.href) {
              const isActive =
                location.hash === item.href ||
                (!location.hash && item.href === "#dashboard-overview");
              return (
                <a
                  key={item.href}
                  href={item.href}
                  className={`dashboard-nav-link${isActive ? " active" : ""}`}
                  onClick={(e) => handleAnchorClick(e, item.href)}
                >
                  <Icon size={15} aria-hidden="true" />
                  <span>{item.label}</span>
                </a>
              );
            }

            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `dashboard-nav-link${isActive ? " active" : ""}`
                }
                onClick={closeMenu}
              >
                <Icon size={15} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="header-user">
          <div className="header-user-actions">
            <NotificationBell />
            <ThemeToggle />
          </div>

          <div className="profile-menu-container" ref={profileMenuRef}>
            <button
              type="button"
              className="profile-trigger-btn"
              aria-label="Open account menu"
              aria-expanded={profileMenuOpen}
              aria-haspopup="menu"
              title={`${displayName} (${normalizedRole.toUpperCase()})`}
              onClick={() => setProfileMenuOpen((prev) => !prev)}
            >
              <UserAvatar
                src={user?.profilePhoto}
                name={displayName}
                size={28}
              />
              <span className="header-user-name">{displayName}</span>
              <span className={`header-role-tag ${normalizedRole}`}>
                {normalizedRole.toUpperCase()}
              </span>
              <ChevronDown
                size={15}
                className={`profile-chevron${profileMenuOpen ? " is-open" : ""}`}
                aria-hidden="true"
              />
            </button>

            <AnimatePresence>
              {profileMenuOpen && (
                <motion.div
                  className="profile-dropdown"
                  role="menu"
                  aria-label="User profile menu"
                  initial={{ opacity: 0, y: -8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                >
                  <div className="profile-dropdown-header">
                    <UserAvatar
                      src={user?.profilePhoto}
                      name={displayName}
                      size={42}
                    />
                    <div className="profile-dropdown-meta">
                      <strong>{displayName}</strong>
                      <span>{user?.email || `${normalizedRole}@campus.edu`}</span>
                      {(user?.department || user?.enrollmentNumber) && (
                        <span>
                          {[user?.department, user?.enrollmentNumber]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="profile-dropdown-list">
                    <button
                      type="button"
                      className="profile-dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        navigate("/profile");
                      }}
                    >
                      <UserIcon size={16} aria-hidden="true" />
                      <span>My Profile</span>
                    </button>

                    <button
                      type="button"
                      className="profile-dropdown-item"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        setSettingsOpen(true);
                      }}
                    >
                      <Settings size={16} aria-hidden="true" />
                      <span>Account Settings</span>
                    </button>

                    <div className="profile-dropdown-divider" />

                    <button
                      type="button"
                      className="profile-dropdown-item is-danger"
                      role="menuitem"
                      onClick={() => {
                        setProfileMenuOpen(false);
                        onLogout?.();
                      }}
                    >
                      <LogOut size={16} aria-hidden="true" />
                      <span>Logout</span>
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <AnimatePresence>
          {menuOpen && (
            <motion.nav
              id="dashboard-mobile-navigation"
              className="mobile-nav-drawer"
              aria-label="Mobile primary navigation"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.2 }}
            >
              {items.map((item) => {
                const Icon = item.Icon;
                if (item.href) {
                  const isActive =
                    location.hash === item.href ||
                    (!location.hash && item.href === "#dashboard-overview");
                  return (
                    <a
                      key={item.href}
                      href={item.href}
                      className={`dashboard-nav-link${isActive ? " active" : ""}`}
                      onClick={(e) => handleAnchorClick(e, item.href)}
                    >
                      <Icon size={16} aria-hidden="true" />
                      <span>{item.label}</span>
                    </a>
                  );
                }

                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    className={({ isActive }) =>
                      `dashboard-nav-link${isActive ? " active" : ""}`
                    }
                    onClick={closeMenu}
                  >
                    <Icon size={16} aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}

              <div className="mobile-nav-actions">
                <button
                  type="button"
                  className="cancel-button"
                  style={{ flex: 1 }}
                  onClick={() => {
                    closeMenu();
                    navigate("/profile");
                  }}
                >
                  <UserIcon size={15} />
                  <span>Profile</span>
                </button>
                <button
                  type="button"
                  className="cancel-button"
                  style={{ flex: 1 }}
                  onClick={() => {
                    closeMenu();
                    setSettingsOpen(true);
                  }}
                >
                  <Settings size={15} />
                  <span>Settings</span>
                </button>
                <button
                  type="button"
                  className="danger-button"
                  style={{ flex: 1 }}
                  onClick={() => {
                    closeMenu();
                    onLogout?.();
                  }}
                >
                  <LogOut size={15} />
                  <span>Logout</span>
                </button>
              </div>
            </motion.nav>
          )}
        </AnimatePresence>

        <div className="scroll-progress-track" aria-hidden="true">
          <div ref={progressBarRef} className="scroll-progress-bar" />
        </div>
      </motion.header>

      <ProfileSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
};

export default Navbar;
