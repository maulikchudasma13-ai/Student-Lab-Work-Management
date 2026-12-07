import { useEffect, useRef, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Menu, X, LogOut } from "lucide-react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import ThemeToggle from "./ThemeToggle";
import NotificationBell from "./NotificationBell";

gsap.registerPlugin(useGSAP);

const NAVIGATION = {
  admin: [
    { label: "Overview", href: "#dashboard-overview" },
    { label: "Subjects", href: "#subject-management" },
  ],
  faculty: [
    { label: "Dashboard", to: "/faculty", end: true },
    { label: "MCQ Tests", to: "/faculty/quizzes" },
    { label: "AI Assistant", to: "/faculty/assistant" },
  ],
  student: [
    { label: "Dashboard", to: "/student", end: true },
    { label: "MCQ Tests", to: "/student/quizzes" },
    { label: "AI Assistant", to: "/student/assistant" },
  ],
};

/**
 * Sticky frosted-glass dashboard navbar with role-based navigation,
 * scroll progress bar, notification bell, theme switch, and @gsap/react entrance.
 */
const Navbar = ({
  role = "student",
  title = "Student Lab Management",
  subtitle = "Dashboard",
  user,
  onLogout,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const headerRef = useRef(null);
  const progressRef = useRef(null);
  const location = useLocation();
  const items = NAVIGATION[role] || NAVIGATION.student;

  useEffect(() => {
    setMenuOpen(false);
  }, [location.pathname, location.hash]);

  // Subtle mount animation while clearing transform so fixed popovers position to viewport
  useGSAP(
    () => {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

      if (prefersReducedMotion || !headerRef.current) return;

      gsap.from(headerRef.current, {
        y: -14,
        opacity: 0,
        duration: 0.42,
        ease: "power3.out",
        clearProps: "transform,opacity",
      });
    },
    { scope: headerRef }
  );

  // Track page scroll for elevated frosted glass header & top progress bar
  useEffect(() => {
    const updateScrollState = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      setScrolled(scrollTop > 12);

      if (progressRef.current) {
        const docHeight =
          document.documentElement.scrollHeight - window.innerHeight;
        const ratio =
          docHeight > 0 ? Math.min(Math.max(scrollTop / docHeight, 0), 1) : 0;
        gsap.set(progressRef.current, { scaleX: ratio });
      }
    };

    updateScrollState();
    window.addEventListener("scroll", updateScrollState, { passive: true });
    window.addEventListener("resize", updateScrollState);

    return () => {
      window.removeEventListener("scroll", updateScrollState);
      window.removeEventListener("resize", updateScrollState);
    };
  }, [location.pathname]);

  const closeMenu = () => setMenuOpen(false);

  const handleAnchorClick = (event, href) => {
    closeMenu();
    const targetId = href.replace(/^#/, "");
    const targetEl = document.getElementById(targetId);

    if (window.__slwmLenis && targetEl) {
      event.preventDefault();
      window.history.replaceState(null, "", href);
      const offset = window.innerWidth < 960 ? -150 : -102;
      window.__slwmLenis.scrollTo(targetEl, { offset, duration: 0.85 });
    }
  };

  return (
    <header
      ref={headerRef}
      className={`dashboard-header${menuOpen ? " menu-open" : ""}${
        scrolled ? " navbar-scrolled" : ""
      }`}
    >
      <div className="dashboard-brand">
        <span className="dashboard-brand-mark" aria-hidden="true">
          SL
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
        aria-controls="dashboard-primary-navigation"
        onClick={() => setMenuOpen((open) => !open)}
      >
        {menuOpen ? <X size={20} /> : <Menu size={20} />}
        <span>{menuOpen ? "Close" : "Menu"}</span>
      </button>

      <nav
        id="dashboard-primary-navigation"
        className={`dashboard-nav${menuOpen ? " is-open" : ""}`}
        aria-label="Primary navigation"
      >
        {items.map((item) =>
          item.href ? (
            <a
              key={item.href}
              href={item.href}
              className={`dashboard-nav-link${
                location.hash === item.href ||
                (!location.hash && item.href === "#dashboard-overview")
                  ? " active"
                  : ""
              }`}
              onClick={(e) => handleAnchorClick(e, item.href)}
            >
              {item.label}
            </a>
          ) : (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `dashboard-nav-link${isActive ? " active" : ""}`
              }
              onClick={closeMenu}
            >
              {item.label}
            </NavLink>
          )
        )}
      </nav>

      <div className="header-user">
        <div
          className="header-user-badge"
          title={`${user?.name || "User"} (${(user?.role || role).toUpperCase()})`}
        >
          <span className="header-user-avatar">
            {(user?.name || "U")[0].toUpperCase()}
          </span>
          <span className="header-user-name">{user?.name || "User"}</span>
          <span
            className={`header-role-tag ${(user?.role || role).toLowerCase()}`}
          >
            {(user?.role || role).toUpperCase()}
          </span>
        </div>
        <div className="header-user-actions">
          <NotificationBell />
          <ThemeToggle />
          <button
            type="button"
            className="header-logout-button"
            onClick={onLogout}
            title="Logout"
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </div>

      <div className="scroll-progress-track" aria-hidden="true">
        <div ref={progressRef} className="scroll-progress-bar" />
      </div>
    </header>
  );
};

export default Navbar;
