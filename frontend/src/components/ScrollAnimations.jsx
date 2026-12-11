import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Lenis from "lenis";

/**
 * Provides smooth wheel scrolling via Lenis plus a Motion animated
 * floating scroll-to-top button that respects reduced-motion preferences.
 */
const ScrollAnimations = () => {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [showBackToTop, setShowBackToTop] = useState(false);

  useEffect(() => {
    const onNativeScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setShowBackToTop(y > 320);
    };

    if (prefersReducedMotion) {
      onNativeScroll();
      window.addEventListener("scroll", onNativeScroll, { passive: true });
      return () => window.removeEventListener("scroll", onNativeScroll);
    }

    const lenis = new Lenis({
      duration: 0.95,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.3,
    });

    window.__slwmLenis = lenis;

    const handleLenisScroll = (e) => {
      setShowBackToTop((e?.scroll ?? window.scrollY ?? 0) > 320);
    };

    lenis.on("scroll", handleLenisScroll);

    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      window.cancelAnimationFrame(rafId);
      lenis.off("scroll", handleLenisScroll);
      lenis.destroy();
      if (window.__slwmLenis === lenis) {
        delete window.__slwmLenis;
      }
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    if (window.__slwmLenis) {
      if (!location.hash) {
        window.__slwmLenis.scrollTo(0, { immediate: true });
      }
      window.__slwmLenis.resize();
    } else if (!location.hash) {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  const scrollToTop = () => {
    if (window.__slwmLenis) {
      window.__slwmLenis.scrollTo(0, { duration: 0.85 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (
    location.pathname === "/login" ||
    location.pathname.endsWith("/assistant")
  ) {
    return null;
  }

  return (
    <AnimatePresence>
      {showBackToTop && (
        <motion.button
          type="button"
          className="scroll-to-top-btn"
          aria-label="Scroll back to top"
          title="Back to top"
          onClick={scrollToTop}
          initial={{ opacity: 0, y: 14, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.9 }}
          whileHover={{ y: -2, scale: 1.04 }}
          whileTap={{ scale: 0.95 }}
          transition={{ duration: 0.2 }}
        >
          <ArrowUp size={18} strokeWidth={2.2} aria-hidden="true" />
        </motion.button>
      )}
    </AnimatePresence>
  );
};

export default ScrollAnimations;
