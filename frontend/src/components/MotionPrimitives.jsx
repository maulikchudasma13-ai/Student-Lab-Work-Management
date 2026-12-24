import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useSpring,
} from "motion/react";

const EASE_SMOOTH = [0.22, 1, 0.36, 1];
const MAX_TILT_DEG = 8;

// Single shared IntersectionObserver so sections animate fade + slide-up once
// when first scrolled into view, with zero MutationObserver scans or repeats.
let sharedOnceObserver = null;
const observedCallbacks = new WeakMap();

const getSharedOnceObserver = () => {
  if (sharedOnceObserver || typeof IntersectionObserver === "undefined") {
    return sharedOnceObserver;
  }

  sharedOnceObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting || entry.boundingClientRect.bottom < 0) {
          const onReveal = observedCallbacks.get(entry.target);
          observedCallbacks.delete(entry.target);
          sharedOnceObserver.unobserve(entry.target);
          if (typeof onReveal === "function") onReveal();
        }
      }
    },
    {
      root: null,
      rootMargin: "0px 0px -20px 0px",
      threshold: 0.04,
    }
  );

  return sharedOnceObserver;
};

export const MotionPage = ({ children, className = "" }) => {
  const prefersReduced = useReducedMotion();

  if (prefersReduced) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      className={className}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, ease: EASE_SMOOTH }}
    >
      {children}
    </motion.div>
  );
};

/**
 * Section wrapper: fades & slides up ONCE on first intersection (320ms, transform + opacity only).
 */
export const MotionCard = ({
  children,
  className = "",
  id,
  as = "section",
  ...rest
}) => {
  const elRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const [revealed, setRevealed] = useState(Boolean(prefersReduced));
  const [animating, setAnimating] = useState(false);

  useEffect(() => {
    const node = elRef.current;
    if (!node || prefersReduced || revealed) return undefined;

    if (typeof IntersectionObserver === "undefined") {
      setRevealed(true);
      return undefined;
    }

    const viewportH = window.innerHeight || 800;
    const rect = node.getBoundingClientRect();
    if (rect.top <= viewportH * 0.96) {
      setRevealed(true);
      return undefined;
    }

    const observer = getSharedOnceObserver();
    observedCallbacks.set(node, () => {
      setAnimating(true);
      setRevealed(true);
    });
    observer.observe(node);

    return () => {
      observedCallbacks.delete(node);
      observer.unobserve(node);
    };
  }, [prefersReduced, revealed]);

  const Component = as === "div" ? "div" : "section";
  const revealClass = prefersReduced
    ? ""
    : `slwm-section-reveal${revealed ? " is-visible" : ""}${
        animating ? " is-animating" : ""
      }`;

  return (
    <Component
      ref={elRef}
      id={id}
      className={`${className} ${revealClass}`.trim()}
      onTransitionEnd={(e) => {
        if (e.target === e.currentTarget && animating) {
          setAnimating(false);
        }
      }}
      {...rest}
    >
      {children}
    </Component>
  );
};

/**
 * Dashboard stat card with subtle 3D mouse hover tilt (max 8 deg).
 * Strictly disabled on touch/coarse pointers and prefers-reduced-motion.
 */
export const TiltStatCard = ({ children, className = "dashboard-card", ...rest }) => {
  const cardRef = useRef(null);
  const prefersReduced = useReducedMotion();
  const [finePointer, setFinePointer] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
      return undefined;
    }
    const mq = window.matchMedia("(hover: hover) and (pointer: fine)");
    const update = () => setFinePointer(Boolean(mq.matches));
    update();
    mq.addEventListener?.("change", update);
    return () => mq.removeEventListener?.("change", update);
  }, []);

  const tiltEnabled = !prefersReduced && finePointer;
  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24, mass: 0.5 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24, mass: 0.5 });

  if (!tiltEnabled) {
    return (
      <div className={`${className} slwm-stat-tilt`.trim()} {...rest}>
        {children}
      </div>
    );
  }

  const handlePointerMove = (e) => {
    const node = cardRef.current;
    if (!node) return;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = (e.clientX - rect.left) / rect.width - 0.5; // -0.5 .. 0.5
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    const nextRotateY = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, nx * (MAX_TILT_DEG * 2)));
    const nextRotateX = Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, -ny * (MAX_TILT_DEG * 2)));
    rawRotateX.set(nextRotateX);
    rawRotateY.set(nextRotateY);
  };

  const resetTilt = () => {
    setHovered(false);
    rawRotateX.set(0);
    rawRotateY.set(0);
  };

  return (
    <motion.div
      ref={cardRef}
      className={`${className} slwm-stat-tilt`.trim()}
      style={{
        transformPerspective: 900,
        rotateX,
        rotateY,
        willChange: hovered ? "transform" : "auto",
      }}
      onPointerEnter={() => setHovered(true)}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetTilt}
      {...rest}
    >
      {children}
    </motion.div>
  );
};

export const MotionModal = ({
  open,
  onClose,
  children,
  maxWidthClass = "",
  ariaLabel = "Dialog",
}) => {
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    if (!open || typeof document === "undefined") return undefined;
    const root = document.documentElement;
    root.classList.add("slwm-modal-open");
    return () => {
      root.classList.remove("slwm-modal-open");
    };
  }, [open]);

  const modalVariants = prefersReduced
    ? {
        initial: { opacity: 0 },
        animate: { opacity: 1 },
        exit: { opacity: 0 },
      }
    : {
        initial: { opacity: 0, scale: 0.94, rotateX: 8, y: 12 },
        animate: { opacity: 1, scale: 1, rotateX: 0, y: 0 },
        exit: { opacity: 0, scale: 0.96, rotateX: 4, y: 8 },
      };

  const content = (
    <AnimatePresence>
      {open && (
        <motion.div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={ariaLabel}
          style={{ perspective: 1100 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && onClose) {
              onClose();
            }
          }}
        >
          <motion.div
            className={`admin-modal ${maxWidthClass}`.trim()}
            style={{ transformOrigin: "center top" }}
            initial={modalVariants.initial}
            animate={modalVariants.animate}
            exit={modalVariants.exit}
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
