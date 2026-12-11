import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const ToastContext = createContext(null);

const DEFAULT_DURATIONS = {
  success: 3800,
  info: 4200,
  warning: 5000,
  error: 6000,
};

const TOAST_META = {
  success: {
    Icon: CheckCircle2,
    defaultTitle: "Success",
  },
  error: {
    Icon: AlertCircle,
    defaultTitle: "Error",
  },
  warning: {
    Icon: AlertTriangle,
    defaultTitle: "Warning",
  },
  info: {
    Icon: Info,
    defaultTitle: "Information",
  },
};

export const ToastProvider = ({ children }) => {
  const [toasts, setToasts] = useState([]);
  const timersRef = useRef(new Map());
  const recentSignaturesRef = useRef(new Map());

  const dismissToast = useCallback((id) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      window.clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const clearAllToasts = useCallback(() => {
    for (const timerId of timersRef.current.values()) {
      window.clearTimeout(timerId);
    }
    timersRef.current.clear();
    setToasts([]);
  }, []);

  useEffect(() => {
    const activeTimers = timersRef.current;
    return () => {
      for (const timerId of activeTimers.values()) {
        window.clearTimeout(timerId);
      }
      activeTimers.clear();
    };
  }, []);

  const showToast = useCallback(
    ({ type = "info", title, message, duration, dedupeKey } = {}) => {
      const cleanMessage = String(message || "").trim();
      if (!cleanMessage) return null;

      const normalizedType = TOAST_META[type] ? type : "info";
      const signature = `${normalizedType}::${dedupeKey || cleanMessage}`;
      const now = Date.now();
      const lastShownAt = recentSignaturesRef.current.get(signature) || 0;

      // Suppress identical duplicate toasts fired in quick succession
      if (now - lastShownAt < 1400) {
        return null;
      }
      recentSignaturesRef.current.set(signature, now);

      const id = `toast-${now}-${Math.random().toString(36).slice(2, 7)}`;
      const resolvedDuration =
        Number.isFinite(Number(duration)) && Number(duration) >= 0
          ? Number(duration)
          : DEFAULT_DURATIONS[normalizedType];

      setToasts((prev) => {
        const filtered = prev.filter((item) => item.signature !== signature);
        return [
          ...filtered.slice(-3),
          {
            id,
            signature,
            type: normalizedType,
            title: title || TOAST_META[normalizedType].defaultTitle,
            message: cleanMessage,
          },
        ];
      });

      if (resolvedDuration > 0) {
        const timerId = window.setTimeout(() => {
          dismissToast(id);
        }, resolvedDuration);
        timersRef.current.set(id, timerId);
      }

      return id;
    },
    [dismissToast]
  );

  const api = useMemo(
    () => ({
      showToast,
      dismissToast,
      clearAllToasts,
      success: (message, options = {}) =>
        showToast({ ...options, type: "success", message }),
      error: (message, options = {}) =>
        showToast({ ...options, type: "error", message }),
      warning: (message, options = {}) =>
        showToast({ ...options, type: "warning", message }),
      info: (message, options = {}) =>
        showToast({ ...options, type: "info", message }),
    }),
    [showToast, dismissToast, clearAllToasts]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}

      <div
        className="slwm-toast-viewport"
        role="region"
        aria-label="Notifications"
        aria-live="polite"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const { Icon } = TOAST_META[item.type] || TOAST_META.info;
            return (
              <motion.div
                key={item.id}
                layout
                role={item.type === "error" || item.type === "warning" ? "alert" : "status"}
                className={`slwm-toast is-${item.type}`}
                initial={{ opacity: 0, y: -14, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              >
                <span className="slwm-toast-icon" aria-hidden="true">
                  <Icon size={18} />
                </span>
                <div className="slwm-toast-body">
                  <strong>{item.title}</strong>
                  <p>{item.message}</p>
                </div>
                <button
                  type="button"
                  className="slwm-toast-close"
                  onClick={() => dismissToast(item.id)}
                  aria-label="Dismiss notification"
                  title="Close"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useToast = () => useContext(ToastContext);
