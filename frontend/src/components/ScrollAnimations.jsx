import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Lenis from "lenis";

const REVEAL_SELECTOR =
  ".dashboard-card, .stat-card, .visual-showcase-item, .slwm-photo-card.is-compact, .slwm-photo-user-tile, .practical-item, .quiz-test-card";

/**
 * Provides smooth desktop wheel scrolling via Lenis, native touch momentum on
 * mobile devices, alternating left/right GPU scroll-reveal effects, and a
 * floating scroll-to-top button.
 */
const ScrollAnimations = () => {
  const location = useLocation();
  const prefersReducedMotion = useReducedMotion();
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Desktop Lenis smooth scroll + modal lock sync + passive mobile scroll tracking
  useEffect(() => {
    const isCoarsePointer =
      typeof window !== "undefined" &&
      Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);

    const onNativeScroll = () => {
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      setShowBackToTop(y > 320);
    };

    if (prefersReducedMotion || isCoarsePointer) {
      onNativeScroll();
      window.addEventListener("scroll", onNativeScroll, { passive: true });
      return () => window.removeEventListener("scroll", onNativeScroll);
    }

    const lenis = new Lenis({
      lerp: 0.1,
      duration: 0.85,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.92,
    });

    window.__slwmLenis = lenis;

    const handleLenisScroll = (e) => {
      setShowBackToTop((e?.scroll ?? window.scrollY ?? 0) > 320);
    };
    lenis.on("scroll", handleLenisScroll);

    const syncModalPause = () => {
      if (document.documentElement.classList.contains("slwm-modal-open")) {
        lenis.stop();
      } else {
        lenis.start();
      }
    };
    syncModalPause();

    const modalObserver = new MutationObserver(syncModalPause);
    modalObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class"],
    });

    let rafId = 0;
    const raf = (time) => {
      lenis.raf(time);
      rafId = window.requestAnimationFrame(raf);
    };
    rafId = window.requestAnimationFrame(raf);

    return () => {
      modalObserver.disconnect();
      window.cancelAnimationFrame(rafId);
      lenis.off("scroll", handleLenisScroll);
      lenis.destroy();
      if (window.__slwmLenis === lenis) {
        delete window.__slwmLenis;
      }
    };
  }, [prefersReducedMotion]);

  // Directional Left & Right GPU Scroll Reveal across cards & grid items
  useEffect(() => {
    if (
      prefersReducedMotion ||
      typeof window === "undefined" ||
      typeof IntersectionObserver === "undefined"
    ) {
      return undefined;
    }

    const observed = new WeakSet();
    let sequenceCounter = 0;

    const intersectionObserver = new IntersectionObserver(
      (entries) => {
        let batchStagger = 0;
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.bottom < 0) {
            const delayMs = entry.isIntersecting ? Math.min(batchStagger * 55, 165) : 0;
            if (entry.isIntersecting) batchStagger += 1;
            entry.target.style.setProperty("--slwm-reveal-delay", `${delayMs}ms`);
            entry.target.classList.add("slwm-reveal-visible");
            entry.target.classList.remove(
              "slwm-reveal-pending",
              "slwm-reveal-left",
              "slwm-reveal-right"
            );
            intersectionObserver.unobserve(entry.target);
          }
        }
      },
      {
        root: null,
        rootMargin: "0px 0px -18px 0px",
        threshold: 0.04,
      }
    );

    const registerElements = () => {
      const viewportHeight = window.innerHeight || 800;
      const viewportCenterX = (window.innerWidth || 1024) / 2;
      const nodes = document.querySelectorAll(REVEAL_SELECTOR);

      nodes.forEach((node) => {
        if (observed.has(node)) return;
        if (node.closest(".admin-modal, .notification-dropdown")) return;
        observed.add(node);

        const rect = node.getBoundingClientRect();
        if (rect.top <= viewportHeight * 0.96) {
          node.classList.add("slwm-reveal-visible");
          node.classList.remove(
            "slwm-reveal-pending",
            "slwm-reveal-left",
            "slwm-reveal-right"
          );
          return;
        }

        // Slide cards from left or right based on horizontal column placement,
        // or alternate left -> right cleanly on centered/single-column layouts.
        const cardCenterX = rect.left + rect.width / 2;
        const horizontalOffset = cardCenterX - viewportCenterX;
        const sideClass =
          Math.abs(horizontalOffset) > 24
            ? horizontalOffset < 0
              ? "slwm-reveal-left"
              : "slwm-reveal-right"
            : sequenceCounter % 2 === 0
              ? "slwm-reveal-left"
              : "slwm-reveal-right";
        sequenceCounter += 1;

        node.classList.add("slwm-reveal-pending", sideClass);
        intersectionObserver.observe(node);
      });
    };

    registerElements();

    let scheduled = false;
    const domObserver = new MutationObserver(() => {
      if (scheduled) return;
      scheduled = true;
      window.requestAnimationFrame(() => {
        scheduled = false;
        registerElements();
      });
    });

    domObserver.observe(document.body, { childList: true, subtree: true });

    return () => {
      domObserver.disconnect();
      intersectionObserver.disconnect();
    };
  }, [location.pathname, prefersReducedMotion]);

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
