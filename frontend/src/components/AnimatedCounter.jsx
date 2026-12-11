import { useEffect, useRef, useState } from "react";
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
  duration = 0.75,
  className = "",
  style,
}) {
  const numericTarget = Number(value);
  const safeTarget = Number.isFinite(numericTarget) ? numericTarget : 0;
  const prefersReduced = useReducedMotion();

  const prevValueRef = useRef(0);
  const [displayValue, setDisplayValue] = useState(
    prefersReduced ? safeTarget : 0
  );

  useEffect(() => {
    if (prefersReduced) {
      prevValueRef.current = safeTarget;
      setDisplayValue(safeTarget);
      return undefined;
    }

    const startVal = prevValueRef.current;
    const controls = animate(startVal, safeTarget, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => {
        setDisplayValue(latest);
      },
      onComplete: () => {
        prevValueRef.current = safeTarget;
        setDisplayValue(safeTarget);
      },
    });

    return () => controls.stop();
  }, [safeTarget, duration, prefersReduced]);

  return (
    <span
      className={`motion-counter ${className}`.trim()}
      style={style}
      data-counter-target={safeTarget}
    >
      {formatCounterValue(displayValue, decimals, prefix, suffix)}
    </span>
  );
}
