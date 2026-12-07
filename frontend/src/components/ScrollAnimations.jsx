import { useEffect, useState } from "react";
import { useLocation } from "react-router-dom";
import { ArrowUp } from "lucide-react";
import Lenis from "lenis";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

/**
 * Configures global Lenis smooth scrolling paired with @gsap/react useGSAP
 * ScrollTrigger section reveals, hero parallax, modal animations, and a scroll-to-top button.
 */
const ScrollAnimations = () => {
  const location = useLocation();
  const [showBackToTop, setShowBackToTop] = useState(false);

  // Initialize Lenis smooth scroll synced with GSAP ticker
  useEffect(() => {
    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    if (prefersReducedMotion) {
      return undefined;
    }

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.4,
    });

    window.__slwmLenis = lenis;

    const handleScroll = (e) => {
      ScrollTrigger.update();
      setShowBackToTop((e?.scroll || window.scrollY || 0) > 360);
    };

    lenis.on("scroll", handleScroll);

    const tickerCallback = (time) => {
      lenis.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      gsap.ticker.remove(tickerCallback);
      lenis.off("scroll", handleScroll);
      lenis.destroy();
      if (window.__slwmLenis === lenis) {
        delete window.__slwmLenis;
      }
    };
  }, []);

  // Reset scroll position when navigating between routes without hash anchors
  useEffect(() => {
    if (window.__slwmLenis) {
      if (!location.hash) {
        window.__slwmLenis.scrollTo(0, { immediate: true });
      }
      window.__slwmLenis.resize();
    }
  }, [location.pathname, location.hash]);

  // Configure @gsap/react useGSAP reveals, charts, hero parallax, and modal animations
  useGSAP(
    (_context, contextSafe) => {
      const prefersReducedMotion =
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

      if (prefersReducedMotion) return undefined;

      let isDisposed = false;

      const animateBatchElements = (
        selector,
        doneClass,
        fromVars,
        toVars,
        clearProps = "transform,opacity"
      ) => {
        if (isDisposed) return;
        const viewportH = window.innerHeight || 900;
        const rawNodes = Array.from(
          document.querySelectorAll(`${selector}:not(.${doneClass})`)
        );

        const pendingNodes = rawNodes.filter((el) => {
          const rect = el.getBoundingClientRect();
          if (rect.width === 0 && rect.height === 0) {
            return false;
          }
          if (rect.bottom < 0) {
            el.classList.add(doneClass);
            return false;
          }
          return true;
        });

        if (pendingNodes.length === 0) return;

        const visibleNow = pendingNodes.filter(
          (el) => el.getBoundingClientRect().top <= viewportH * 0.96
        );
        const belowFold = pendingNodes.filter(
          (el) => el.getBoundingClientRect().top > viewportH * 0.96
        );

        if (visibleNow.length > 0) {
          visibleNow.forEach((el) => el.classList.add(doneClass));
          gsap.fromTo(visibleNow, fromVars, {
            ...toVars,
            clearProps,
          });
        }

        if (belowFold.length > 0) {
          ScrollTrigger.batch(belowFold, {
            start: "top 95%",
            once: true,
            onEnter: (batch) => {
              batch.forEach((el) => el.classList.add(doneClass));
              gsap.fromTo(batch, fromVars, {
                ...toVars,
                clearProps,
              });
            },
          });
        }
      };

      const revealDynamicElements = () => {
        if (isDisposed) return;

        animateBatchElements(
          ".dashboard-card",
          "is-revealed",
          { y: 16, opacity: 0.25 },
          { y: 0, opacity: 1, duration: 0.45, stagger: 0.05, ease: "power2.out" }
        );

        animateBatchElements(
          '[data-gsap-bar="y"]',
          "is-bar-revealed",
          { scaleY: 0, transformOrigin: "bottom center" },
          { scaleY: 1, duration: 0.65, stagger: 0.04, ease: "power3.out" },
          "transform"
        );

        animateBatchElements(
          '[data-gsap-bar="x"]',
          "is-bar-revealed",
          { scaleX: 0, transformOrigin: "left center" },
          { scaleX: 1, duration: 0.68, stagger: 0.045, ease: "power3.out" },
          "transform"
        );

        animateBatchElements(
          "tbody tr",
          "is-row-revealed",
          { y: 10, opacity: 0.3 },
          { y: 0, opacity: 1, duration: 0.36, stagger: 0.028, ease: "power2.out" }
        );

        animateBatchElements(
          ".practical-item, .submission-item",
          "is-card-item-revealed",
          { y: 14, opacity: 0.25 },
          { y: 0, opacity: 1, duration: 0.42, stagger: 0.05, ease: "power2.out" }
        );

        animateBatchElements(
          ".status-badge",
          "is-badge-revealed",
          { scale: 0.85, opacity: 0.4 },
          { scale: 1, opacity: 1, duration: 0.38, stagger: 0.035, ease: "back.out(1.7)" }
        );

        // Subtle modal entrance when opened dynamically
        const freshModals = Array.from(
          document.querySelectorAll(".admin-modal:not(.is-modal-revealed)")
        );
        if (freshModals.length > 0) {
          freshModals.forEach((m) => m.classList.add("is-modal-revealed"));
          gsap.fromTo(
            freshModals,
            { y: 14, scale: 0.97, opacity: 0.4 },
            {
              y: 0,
              scale: 1,
              opacity: 1,
              duration: 0.28,
              ease: "power2.out",
              clearProps: "transform,opacity",
            }
          );
        }

        // Subtle hero image scroll parallax on non-mobile viewports
        if (window.innerWidth >= 768) {
          const heroImages = Array.from(
            document.querySelectorAll('[data-gsap-parallax="hero"]:not(.is-parallax-bound)')
          );
          heroImages.forEach((img) => {
            img.classList.add("is-parallax-bound");
            const container = img.closest(".slwm-hero") || img.parentElement;
            if (!container) return;
            gsap.fromTo(
              img,
              { yPercent: -5 },
              {
                yPercent: 5,
                ease: "none",
                scrollTrigger: {
                  trigger: container,
                  start: "top bottom",
                  end: "bottom top",
                  scrub: true,
                },
              }
            );
          });
        }

        ScrollTrigger.refresh();
      };

      const titleNodes = document.querySelectorAll(
        ".dashboard-content > h1, .dashboard-content > p"
      );
      if (titleNodes.length > 0) {
        gsap.from(titleNodes, {
          y: 12,
          opacity: 0,
          duration: 0.42,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity",
        });
      }

      const authShell = document.querySelector(".auth-shell");
      if (authShell) {
        gsap.from(authShell, {
          y: 18,
          opacity: 0,
          duration: 0.55,
          ease: "power3.out",
          clearProps: "transform,opacity",
        });
      }

      revealDynamicElements();

      const safeReveal = contextSafe(revealDynamicElements);
      let debounceId = null;
      const rootNode = document.querySelector(".dashboard-content") || document.body;
      const observer = new MutationObserver(() => {
        if (isDisposed) return;
        if (debounceId) window.clearTimeout(debounceId);
        debounceId = window.setTimeout(() => {
          if (isDisposed) return;
          safeReveal();
          window.__slwmLenis?.resize();
        }, 90);
      });

      observer.observe(rootNode, { childList: true, subtree: true });

      return () => {
        isDisposed = true;
        if (debounceId) window.clearTimeout(debounceId);
        observer.disconnect();
      };
    },
    { dependencies: [location.pathname], revertOnUpdate: true }
  );

  const scrollToTop = () => {
    if (window.__slwmLenis) {
      window.__slwmLenis.scrollTo(0, { duration: 0.9 });
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  if (location.pathname === "/login") {
    return null;
  }

  return (
    <button
      type="button"
      className={`scroll-to-top-btn${showBackToTop ? " is-visible" : ""}`}
      aria-label="Scroll back to top"
      title="Back to top"
      onClick={scrollToTop}
    >
      <ArrowUp size={19} aria-hidden="true" />
    </button>
  );
};

export default ScrollAnimations;
