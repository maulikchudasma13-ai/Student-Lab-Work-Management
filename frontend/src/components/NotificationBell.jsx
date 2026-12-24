import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Award,
  Bell,
  BookOpen,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileCheck2,
  GraduationCap,
  MessageSquareText,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";
import { MotionModal } from "./MotionPrimitives";

const getItems = (payload) => {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.notifications)) return payload.notifications;
  if (Array.isArray(payload?.data)) return payload.data;
  return [];
};

const isUnread = (item) =>
  item?.isRead === false ||
  item?.read === false ||
  (!item?.isRead && !item?.read && !item?.readAt);

const TYPE_META = {
  quiz: { label: "MCQ Test", Icon: ClipboardList },
  practical: { label: "Practical", Icon: BookOpen },
  submission: { label: "Submission", Icon: FileCheck2 },
  marks: { label: "Reviewed", Icon: Award },
  feedback: { label: "Feedback", Icon: Award },
  monthly_feedback: { label: "Monthly Feedback", Icon: MessageSquareText },
  deadline: { label: "Deadline", Icon: Clock },
  syllabus: { label: "Syllabus", Icon: GraduationCap },
  completion: { label: "Completed", Icon: CheckCircle2 },
  general: { label: "Syllabus", Icon: GraduationCap },
  system: { label: "System", Icon: Bell },
};

const extractFeedbackFormId = (item) => {
  const metaId = item?.metadata?.feedbackFormId;
  if (metaId) return String(metaId);
  const rawLink = typeof item?.link === "string" ? item.link.trim() : "";
  const match = rawLink.match(/^\/student\/feedback\/([a-f\d]{24})$/i);
  return match ? match[1] : "";
};

const formatDeadlineChip = (value) => {
  if (!value) return "";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const resolveNotificationTarget = (item, userRole = "student") => {
  const role = String(userRole || "student").toLowerCase();
  const type = String(item?.type || "system").toLowerCase();
  const titleText = `${item?.title || ""} ${item?.message || ""}`.toLowerCase();
  const rawLink = typeof item?.link === "string" ? item.link.trim() : "";
  const feedbackFormId = extractFeedbackFormId(item);

  if (type === "monthly_feedback" || feedbackFormId) {
    if (role === "student" && feedbackFormId) {
      return { pathname: `/student/feedback/${feedbackFormId}`, section: "" };
    }
    if (role === "faculty") {
      return { pathname: "/faculty", section: "faculty-feedback-results" };
    }
    if (role === "admin") {
      return { pathname: "/admin", section: "monthly-feedback" };
    }
  }

  let pathname =
    rawLink.startsWith("/") && !rawLink.startsWith("//") ? rawLink.split("#")[0] : "";
  let section = rawLink.includes("#") ? rawLink.split("#")[1] : "";

  if (!pathname) {
    if (type === "quiz" || titleText.includes("mcq")) {
      pathname =
        role === "faculty"
          ? "/faculty/quizzes"
          : role === "admin"
            ? "/admin"
            : "/student/quizzes";
    } else if (
      type === "syllabus" ||
      type === "completion" ||
      type === "general" ||
      titleText.includes("syllabus") ||
      titleText.includes("module")
    ) {
      pathname =
        role === "faculty"
          ? "/faculty"
          : role === "admin"
            ? "/admin"
            : "/student/learning";
    } else if (role === "faculty") {
      pathname = "/faculty";
    } else if (role === "admin") {
      pathname = "/admin";
    } else {
      pathname = "/student";
    }
  }

  if (!section) {
    if (pathname === "/student/quizzes") {
      section = "available-tests";
    } else if (pathname === "/student") {
      if (
        type === "syllabus" ||
        type === "completion" ||
        type === "general"
      ) {
        section = "assigned-syllabi";
      } else if (
        type === "marks" ||
        type === "feedback" ||
        type === "submission" ||
        titleText.includes("review") ||
        titleText.includes("marks") ||
        titleText.includes("feedback")
      ) {
        section = "submission-status";
      } else {
        section = "available-practicals";
      }
    } else if (pathname === "/faculty") {
      if (type === "completion" || titleText.includes("completed")) {
        section = "reading-analytics";
      } else if (
        type === "syllabus" ||
        type === "general" ||
        titleText.includes("syllabus") ||
        titleText.includes("module")
      ) {
        section = "syllabus-management";
      } else if (type === "submission" || titleText.includes("submission")) {
        section = "student-submissions";
      } else {
        section = "practical-assignments";
      }
    } else if (pathname === "/admin") {
      if (type === "quiz") section = "mcq-results";
      else if (type === "completion" || titleText.includes("completed")) section = "reading-analytics";
      else if (type === "syllabus" || type === "general") section = "syllabus-management";
      else if (type === "submission" || type === "marks") section = "submission-overview";
      else if (type === "practical" || type === "deadline") section = "practical-assignments";
      else section = "dashboard-overview";
    }
  }

  return { pathname, section };
};

const NotificationBell = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mobileTop, setMobileTop] = useState(null);
  const [selectedTask, setSelectedTask] = useState(null);
  const rootRef = useRef(null);
  const inFlightRef = useRef(false);
  const abortControllerRef = useRef(null);
  const mountedRef = useRef(true);
  const unreadCount = items.filter(isUnread).length;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      abortControllerRef.current?.abort();
    };
  }, []);

  const loadNotifications = useCallback(async ({ silent = false } = {}) => {
    if (inFlightRef.current) return;
    inFlightRef.current = true;
    if (!silent) {
      setLoading(true);
      setError("");
    }

    const fetchWithRetry = async (attempt = 0) => {
      const controller = new AbortController();
      abortControllerRef.current = controller;
      try {
        return await api.get("/notifications", {
          signal: controller.signal,
        });
      } catch (err) {
        const isCanceled =
          err?.code === "ERR_CANCELED" || err?.name === "CanceledError";
        const isTransientNetworkError = !isCanceled && !err?.response;
        if (isTransientNetworkError && attempt === 0 && mountedRef.current) {
          await new Promise((resolve) => window.setTimeout(resolve, 1200));
          if (!controller.signal.aborted && mountedRef.current) {
            return fetchWithRetry(1);
          }
        }
        throw err;
      }
    };

    try {
      const response = await fetchWithRetry(0);
      if (!mountedRef.current) return;
      setItems(getItems(response.data));
      setError("");
    } catch (err) {
      if (
        !mountedRef.current ||
        err?.code === "ERR_CANCELED" ||
        err?.name === "CanceledError"
      ) {
        return;
      }
      setError(err.response?.data?.message || "Unable to load notifications.");
    } finally {
      inFlightRef.current = false;
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!user) return undefined;
    loadNotifications();

    const handleRefresh = () => {
      loadNotifications({ silent: true });
    };

    const handleVisibilityChange = () => {
      if (typeof document !== "undefined" && !document.hidden) {
        loadNotifications({ silent: true });
      }
    };

    window.addEventListener("slwm:refresh-notifications", handleRefresh);
    document.addEventListener("visibilitychange", handleVisibilityChange);
    const interval = setInterval(() => {
      if (typeof document === "undefined" || !document.hidden) {
        loadNotifications({ silent: true });
      }
    }, 30000);

    return () => {
      window.removeEventListener("slwm:refresh-notifications", handleRefresh);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearInterval(interval);
      abortControllerRef.current?.abort();
    };
  }, [user, loadNotifications]);

  useEffect(() => {
    if (open && user) loadNotifications();
  }, [open, user, loadNotifications]);

  useEffect(() => {
    if (!open) {
      setMobileTop(null);
      return undefined;
    }

    let rafId = 0;
    const updatePosition = () => {
      rafId = 0;
      if (!rootRef.current) return;
      if (window.innerWidth < 768) {
        const rect = rootRef.current.getBoundingClientRect();
        const clampedTop = Math.min(
          Math.max(Math.round(rect.bottom + 8), 58),
          Math.max(window.innerHeight - 260, 72)
        );
        setMobileTop((prev) =>
          prev === null || Math.abs(clampedTop - prev) >= 2 ? clampedTop : prev
        );
      } else {
        setMobileTop((prev) => (prev === null ? prev : null));
      }
    };

    const scheduleUpdate = () => {
      if (rafId) return;
      rafId = window.requestAnimationFrame(updatePosition);
    };

    updatePosition();
    window.addEventListener("resize", scheduleUpdate, { passive: true });
    window.addEventListener("scroll", scheduleUpdate, { passive: true });
    return () => {
      window.removeEventListener("resize", scheduleUpdate);
      window.removeEventListener("scroll", scheduleUpdate);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [open]);

  useEffect(() => {
    const closeOnOutsideClick = (event) => {
      if (rootRef.current && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSelectedTask(null);
      }
    };
    document.addEventListener("mousedown", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("mousedown", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const markOneRead = async (item) => {
    const id = item?._id || item?.id;
    if (!id || !isUnread(item)) return;
    setItems((current) =>
      current.map((entry) =>
        (entry._id || entry.id) === id
          ? { ...entry, isRead: true, read: true, readAt: new Date().toISOString() }
          : entry
      )
    );
    try {
      await api.patch(`/notifications/${id}/read`);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to mark notification as read.");
    }
  };

  const handleNotificationClick = (item) => {
    markOneRead(item);
    const { pathname, section } = resolveNotificationTarget(item, user?.role);
    setOpen(false);

    if (pathname) {
      const targetUrl = section ? `${pathname}#${section}` : pathname;
      navigate(targetUrl);
      if (section) {
        window.dispatchEvent(
          new CustomEvent("slwm:focus-section", { detail: { id: section } })
        );
      }
      return;
    }

    setSelectedTask(item);
  };

  const markAllRead = async () => {
    if (!unreadCount) return;
    try {
      await api.patch("/notifications/read-all");
      setItems((current) =>
        current.map((item) => ({
          ...item,
          isRead: true,
          read: true,
          readAt: item.readAt || new Date().toISOString(),
        }))
      );
    } catch (err) {
      setError(err.response?.data?.message || "Unable to mark all notifications as read.");
    }
  };

  const formatDate = (value) => {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString();
  };

  return (
    <div className="notification-container" ref={rootRef}>
      <button
        type="button"
        className="notification-bell-button"
        aria-label={`Notifications${unreadCount ? `, ${unreadCount} unread` : ""}`}
        aria-expanded={open}
        title="Notifications"
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={18} strokeWidth={2} aria-hidden="true" />
        {unreadCount > 0 && (
          <motion.span
            className="notification-count"
            initial={{ scale: 0.7 }}
            animate={{ scale: 1 }}
            transition={{ type: "spring", stiffness: 450, damping: 20 }}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </motion.span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.section
            className="notification-dropdown"
            aria-label="Notifications"
            style={mobileTop !== null ? { top: `${mobileTop}px` } : undefined}
            initial={{ opacity: 0, y: -8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.96 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="notification-header">
              <div className="notification-header-title">
                <h3>Notifications</h3>
                <p>{unreadCount} unread</p>
              </div>
              <div className="notification-header-actions">
                <button
                  type="button"
                  className="notification-mark-all"
                  disabled={!unreadCount || loading}
                  onClick={markAllRead}
                  title="Mark all as read"
                >
                  <CheckCheck size={14} aria-hidden="true" />
                  <span>Mark all</span>
                </button>
                <button
                  type="button"
                  className="notification-close-btn"
                  aria-label="Close notifications"
                  title="Close"
                  onClick={() => setOpen(false)}
                >
                  <X size={16} aria-hidden="true" />
                </button>
              </div>
            </div>

            {error && <p className="notification-error">{error}</p>}

            <div className="notification-list" data-lenis-prevent>
              {loading && items.length === 0 ? (
                <div className="notification-empty">
                  <p>Loading notifications...</p>
                </div>
              ) : items.length > 0 ? (
                items.map((item) => {
                  const id = item._id || item.id || `${item.title}-${item.createdAt}`;
                  const unread = isUnread(item);
                  const typeKey = String(item.type || "system").toLowerCase();
                  const meta = TYPE_META[typeKey] || TYPE_META.system;
                  const IconComponent = meta.Icon;

                  return (
                    <button
                      type="button"
                      key={id}
                      className={`notification-item${unread ? " unread" : ""}`}
                      onClick={() => handleNotificationClick(item)}
                    >
                      <span className="notification-item-icon" aria-hidden="true">
                        <IconComponent size={16} />
                      </span>

                      <span className="notification-item-content">
                        <span className="notification-item-top">
                          <strong>{item.title || item.heading || "Notification"}</strong>
                          <span className={`notification-type-tag ${typeKey}`}>{meta.label}</span>
                        </span>
                        {typeKey === "monthly_feedback" && item.metadata?.feedbackFormId ? (
                          <span className="notification-fb-meta">
                            {item.metadata.facultyName && (
                              <span className="notification-fb-chip">
                                Faculty: {item.metadata.facultyName}
                              </span>
                            )}
                            {item.metadata.subjectName && (
                              <span className="notification-fb-chip">
                                Subject: {item.metadata.subjectName}
                                {item.metadata.subjectCode ? ` (${item.metadata.subjectCode})` : ""}
                              </span>
                            )}
                            {item.metadata.month && (
                              <span className="notification-fb-chip">
                                {item.metadata.month}
                              </span>
                            )}
                            {item.metadata.semester && (
                              <span className="notification-fb-chip">
                                {item.metadata.semester}
                              </span>
                            )}
                            {item.metadata.deadline && (
                              <span className="notification-fb-chip is-deadline">
                                Deadline: {formatDeadlineChip(item.metadata.deadline)}
                              </span>
                            )}
                          </span>
                        ) : (
                          <span className="notification-message">
                            {item.message || item.description || item.body || ""}
                          </span>
                        )}
                        <span className="notification-item-meta">
                          <small>{formatDate(item.createdAt || item.created_at)}</small>
                          <span className="notification-open-hint">
                            Open <ChevronRight size={13} aria-hidden="true" />
                          </span>
                        </span>
                      </span>

                      {unread && (
                        <span className="notification-dot" aria-label="Unread notification">
                          <span />
                        </span>
                      )}
                    </button>
                  );
                })
              ) : (
                <div className="notification-empty">
                  <Bell size={24} aria-hidden="true" />
                  <p>No notifications yet.</p>
                </div>
              )}
            </div>

            <div className="notification-footer">
              <span>Click a notification to open</span>
              <button
                type="button"
                className="notification-refresh-btn"
                onClick={loadNotifications}
                disabled={loading}
              >
                {loading ? "Refreshing..." : "Refresh"}
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <MotionModal
        open={Boolean(selectedTask)}
        onClose={() => setSelectedTask(null)}
        ariaLabel="Notification details"
      >
        {selectedTask && (
          <>
            <div className="admin-modal-header">
              <h2>{selectedTask.title || "Notification"}</h2>
              <button
                type="button"
                className="modal-close"
                aria-label="Close"
                onClick={() => setSelectedTask(null)}
              >
                <X size={18} />
              </button>
            </div>
            <p>{selectedTask.message || ""}</p>
            <small>{formatDate(selectedTask.createdAt || selectedTask.created_at)}</small>
            <div className="admin-modal-actions">
              <button
                type="button"
                className="view-button"
                onClick={() => setSelectedTask(null)}
              >
                Close
              </button>
            </div>
          </>
        )}
      </MotionModal>
    </div>
  );
};

export default NotificationBell;
