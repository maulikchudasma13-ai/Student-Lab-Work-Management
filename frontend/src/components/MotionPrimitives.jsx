import { useEffect } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";

const EASE_SMOOTH = [0.22, 1, 0.36, 1];

export const MotionPage = ({ children, className = "" }) => (
  <motion.div
    className={className}
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.32, ease: EASE_SMOOTH }}
  >
    {children}
  </motion.div>
);

export const MotionCard = ({
  children,
  className = "",
  delay = 0,
  id,
  as = "section",
  ...rest
}) => {
  const Component = as === "div" ? motion.div : motion.section;
  return (
    <Component
      id={id}
      className={className}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: "some" }}
      transition={{ duration: 0.36, delay, ease: EASE_SMOOTH }}
      {...rest}
    >
      {children}
    </Component>
  );
};

export const MotionModal = ({
  open,
  onClose,
  children,
  maxWidthClass = "",
  ariaLabel = "Dialog",
}) => {
  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const root = document.documentElement;
    root.classList.add("slwm-modal-open");
    return () => {
      root.classList.remove("slwm-modal-open");
    };
  }, [open]);

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          className="admin-modal-backdrop"
          data-lenis-prevent
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && onClose) {
              onClose();
            }
          }}
        >
          <motion.div
            className={`admin-modal ${maxWidthClass}`.trim()}
            data-lenis-prevent
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.24, ease: EASE_SMOOTH }}
            onClick={(e) => e.stopPropagation()}
          >
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
};
