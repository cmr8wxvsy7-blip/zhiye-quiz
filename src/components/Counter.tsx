import { animate, useReducedMotion } from "motion/react";
import { useEffect, useRef } from "react";

export function Counter({ value }: { value: number }) {
  const text = useRef<HTMLSpanElement>(null);
  const reduced = useReducedMotion();
  useEffect(() => {
    const el = text.current;
    if (!el || reduced || !value) return;
    const animation = animate(0, value, {
      duration: 0.95,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: n => { el.textContent = String(Math.round(n)); },
    });
    return () => { animation.stop(); el.textContent = String(value); };
  }, [value, reduced]);
  return <span ref={text}>{value}</span>;
}
