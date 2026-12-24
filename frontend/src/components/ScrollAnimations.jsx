import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

/**
 * Provides IntersectionObserver-driven back-to-top button visibility with
 * native compositor scrolling (zero Lenis RAF loop, zero scroll listeners).
 */
const ScrollAnimations = () => {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const sentinelRef = useRef(null);
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") {
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        setShowBackToTop(!entry.isIntersecting && entry.boundingClientRect.bottom < 0);
      },
      { threshold: 0 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [location.pathname]);

  useEffect(() => {
    if (!location.hash) {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }, [location.pathname, location.hash]);

  const scrollToTop = () => {
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  if (
    location.pathname === "/login" ||
    location.pathname.endsWith("/assistant")
  ) {
    return null;
  }

  return (
    <>
      <span
        ref={sentinelRef}
        className="slwm-scroll-top-sentinel"
        aria-hidden="true"
      />

      <AnimatePresence>
        {showBackToTop && (
          <motion.button
            type="button"
            className="scroll-to-top-btn"
            aria-label="Scroll back to top"
            title="Back to top"
            onClick={scrollToTop}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.92 }}
            animate={prefersReducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.92 }}
            whileHover={prefersReducedMotion ? undefined : { y: -2, scale: 1.04 }}
            whileTap={prefersReducedMotion ? undefined : { scale: 0.95 }}
            transition={{ duration: 0.2 }}
          >
            <ArrowUp size={18} strokeWidth={2.2} aria-hidden="true" />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
};

export default ScrollAnimations;
