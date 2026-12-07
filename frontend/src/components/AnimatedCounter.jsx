import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(ScrollTrigger, useGSAP);

const formatCounterValue = (num, decimals, prefix, suffix) => {
  const safeNum = Number.isFinite(num) ? num : 0;
  const formatted =
    decimals > 0 ? safeNum.toFixed(decimals) : Math.round(safeNum).toString();
  return `${prefix}${formatted}${suffix}`;
};

export default function AnimatedCounter({
  value = 0,
  decimals = 0,
  prefix = "",
  suffix = "",
  duration = 0.85,
  className = "",
  style,
}) {
  const numericTarget = Number(value);
  const safeTarget = Number.isFinite(numericTarget) ? numericTarget : 0;

  const spanRef = useRef(null);
  const proxyRef = useRef({ val: 0 });
  const latestTargetRef = useRef(safeTarget);
  const hasEnteredRef = useRef(false);
  const triggerRef = useRef(null);

  useGSAP(
    () => {
      const el = spanRef.current;
      const proxy = proxyRef.current;
      if (!el) return undefined;

      latestTargetRef.current = safeTarget;
      const target = safeTarget;

      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      if (prefersReduced) {
        proxy.val = target;
        el.textContent = formatCounterValue(target, decimals, prefix, suffix);
        return undefined;
      }

      const animateTo = (nextTarget) => {
        gsap.killTweensOf(proxy);
        if (Math.abs(nextTarget - proxy.val) < 0.0001) {
          el.textContent = formatCounterValue(
            nextTarget,
            decimals,
            prefix,
            suffix
          );
          return;
        }

        gsap.to(proxy, {
          val: nextTarget,
          duration,
          ease: "power2.out",
          overwrite: true,
          onUpdate: () => {
            if (spanRef.current) {
              spanRef.current.textContent = formatCounterValue(
                proxy.val,
                decimals,
                prefix,
                suffix
              );
            }
          },
          onComplete: () => {
            proxy.val = nextTarget;
            if (spanRef.current) {
              spanRef.current.textContent = formatCounterValue(
                nextTarget,
                decimals,
                prefix,
                suffix
              );
            }
          },
        });
      };

      const viewportH = window.innerHeight || 900;
      const rect = el.getBoundingClientRect();
      const isHidden = rect.width === 0 && rect.height === 0;
      const isAtOrAboveFold = rect.top <= viewportH * 0.98;

      if (hasEnteredRef.current || isAtOrAboveFold || isHidden) {
        hasEnteredRef.current = true;
        if (triggerRef.current) {
          triggerRef.current.kill();
          triggerRef.current = null;
        }
        if (isHidden) {
          proxy.val = target;
          el.textContent = formatCounterValue(target, decimals, prefix, suffix);
        } else {
          el.textContent = formatCounterValue(
            proxy.val,
            decimals,
            prefix,
            suffix
          );
          animateTo(target);
        }
      } else {
        el.textContent = formatCounterValue(proxy.val, decimals, prefix, suffix);
        if (!triggerRef.current) {
          triggerRef.current = ScrollTrigger.create({
            trigger: el,
            start: "top 95%",
            once: true,
            onEnter: () => {
              hasEnteredRef.current = true;
              triggerRef.current = null;
              animateTo(latestTargetRef.current);
            },
          });
        }
      }

      return () => {
        gsap.killTweensOf(proxy);
      };
    },
    { dependencies: [safeTarget, decimals, prefix, suffix, duration], scope: spanRef }
  );

  useEffect(() => {
    const proxy = proxyRef.current;
    return () => {
      if (triggerRef.current) {
        triggerRef.current.kill();
        triggerRef.current = null;
      }
      gsap.killTweensOf(proxy);
    };
  }, []);

  return (
    <span
      ref={spanRef}
      className={`gsap-counter ${className}`.trim()}
      style={style}
      data-counter-target={safeTarget}
    >
      {formatCounterValue(safeTarget, decimals, prefix, suffix)}
    </span>
  );
}
