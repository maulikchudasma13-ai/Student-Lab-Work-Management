import { useEffect, useRef } from "react";
import { animate, useReducedMotion } from "motion/react";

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
  duration = 0.42,
  className = "",
  style,
}) {
  const numericTarget = Number(value);
  const safeTarget = Number.isFinite(numericTarget) ? numericTarget : 0;
  const prefersReduced = useReducedMotion();

  const spanRef = useRef(null);
  const prevValueRef = useRef(safeTarget);
  const hasMountedRef = useRef(false);

  useEffect(() => {
    const node = spanRef.current;
    if (!node) return undefined;

    if (prefersReduced) {
      prevValueRef.current = safeTarget;
      node.textContent = formatCounterValue(safeTarget, decimals, prefix, suffix);
      return undefined;
    }

    const startVal = hasMountedRef.current ? prevValueRef.current : 0;
    hasMountedRef.current = true;
    const clampedDuration = Math.min(0.5, Math.max(0.15, duration));

    const controls = animate(startVal, safeTarget, {
      duration: clampedDuration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        if (spanRef.current) {
          spanRef.current.textContent = formatCounterValue(
            latest,
            decimals,
            prefix,
            suffix
          );
        }
      },
      onComplete: () => {
        prevValueRef.current = safeTarget;
        if (spanRef.current) {
          spanRef.current.textContent = formatCounterValue(
            safeTarget,
            decimals,
            prefix,
            suffix
          );
        }
      },
    });

    return () => controls.stop();
  }, [safeTarget, decimals, prefix, suffix, duration, prefersReduced]);

  return (
    <span
      ref={spanRef}
      className={`motion-counter ${className}`.trim()}
      style={style}
      data-counter-target={safeTarget}
    >
      {formatCounterValue(safeTarget, decimals, prefix, suffix)}
    </span>
  );
}
