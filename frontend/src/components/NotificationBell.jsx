import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  X,
  ChevronRight,
  ClipboardList,
  BookOpen,
  FileCheck2,
  Award,
  Clock,
} from "lucide-react";
import api from "../api/axios";
import { useAuth } from "../context/AuthContext";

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
  deadline: { label: "Deadline", Icon: Clock },
  system: { label: "System", Icon: Bell },
};

/**
 * Resolves the safe internal route and target section anchor for a notification.
 */
const resolveNotificationTarget = (item, userRole = "student") => {
  const role = String(userRole || "student").toLowerCase();
  const type = String(item?.type || "system").toLowerCase();
  const titleText = `${item?.title || ""} ${item?.message || ""}`.toLowerCase();
  const rawLink = typeof item?.link === "string" ? item.link.trim() : "";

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
      if (type === "submission" || titleText.includes("submission")) {
        section = "student-submissions";
      } else {
        section = "practical-assignments";
      }
    } else if (pathname === "/admin") {
      if (type === "quiz") section = "mcq-results";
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
  const unreadCount = items.filter(isUnread).length;

  const loadNotifications = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/notifications");
      setItems(getItems(response.data));
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load notifications.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadNotifications();
    const interval = setInterval(loadNotifications, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (open) loadNotifications();
  }, [open]);

  useEffect(() => {
    const updatePosition = () => {
      if (!open || !rootRef.current) return;
      if (window.innerWidth < 768) {
        const rect = rootRef.current.getBoundingClientRect();
        const clampedTop = Math.min(
          Math.max(Math.round(rect.bottom + 8), 58),
          Math.max(window.innerHeight - 260, 72)
        );
        setMobileTop(clampedTop);
      } else {
        setMobileTop(null);
      }
    };

    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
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
      try {
        await api.patch("/notifications/mark-all-read");
      } catch (firstError) {
        if (firstError.response?.status !== 404) throw firstError;
        await api.patch("/notifications/read-all");
      }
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
        onClick={() => setOpen((value) => !value)}
      >
        <Bell size={19} />
        {unreadCount > 0 && (
          <span className="notification-count">{unreadCount > 99 ? "99+" : unreadCount}</span>
        )}
      </button>

      {open && (
        <section
          className="notification-dropdown"
          aria-label="Notifications"
          style={mobileTop !== null ? { top: `${mobileTop}px` } : undefined}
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
              >
                <CheckCheck size={14} />
                <span>Mark all</span>
              </button>
              <button
                type="button"
                className="notification-close-btn"
                aria-label="Close notifications"
                onClick={() => setOpen(false)}
              >
                <X size={16} />
              </button>
            </div>
          </div>

          {error && <p className="notification-error">{error}</p>}

          <div className="notification-list" data-lenis-prevent>
            {loading && items.length === 0 ? (
              <div className="notification-empty">
                <p>Loading notifications…</p>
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
                      <span className="notification-message">
                        {item.message || item.description || item.body || ""}
                      </span>
                      <span className="notification-item-meta">
                        <small>{formatDate(item.createdAt || item.created_at)}</small>
                        <span className="notification-open-hint">
                          Open <ChevronRight size={13} />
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
                <Bell size={24} />
                <p>No notifications yet.</p>
              </div>
            )}
          </div>

          <div className="notification-footer">
            <span>Click a task to open it</span>
            <button
              type="button"
              className="notification-refresh-btn"
              onClick={loadNotifications}
              disabled={loading}
            >
              {loading ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </section>
      )}

      {selectedTask && (
        <div
          className="admin-modal-backdrop"
          data-lenis-prevent
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedTask(null)}
        >
          <div className="admin-modal" data-lenis-prevent onClick={(e) => e.stopPropagation()}>
            <h2>{selectedTask.title || "Notification"}</h2>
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
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationBell;
