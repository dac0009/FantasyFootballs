import { useEffect, useRef, useState } from "react";

export function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** Counts from `from` to `to` once, after `delay` ms. Lands on the exact value. */
export function useCountUp(to: number, { duration = 1400, delay = 0, from = 0 } = {}): number {
  const [value, setValue] = useState(prefersReducedMotion() ? to : from);
  useEffect(() => {
    if (prefersReducedMotion()) { setValue(to); return; }
    let frame = 0;
    let start = 0;
    const timer = window.setTimeout(() => {
      const tick = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / duration);
        const eased = 1 - Math.pow(1 - p, 3);
        setValue(from + (to - from) * eased);
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, delay);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [to, duration, delay, from]);
  return value;
}

const FLAP_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/**
 * Split-flap text: every character shuffles through random letters and
 * settles left to right. Returns the text to show right now.
 */
export function useFlapText(target: string, { delay = 0, perChar = 45, spins = 7 } = {}): string {
  const [shown, setShown] = useState(() => (prefersReducedMotion() ? target : target.replace(/\S/g, " ")));
  const tick = useRef(0);
  useEffect(() => {
    if (prefersReducedMotion()) { setShown(target); return; }
    tick.current = 0;
    let interval = 0;
    const timer = window.setTimeout(() => {
      interval = window.setInterval(() => {
        tick.current += 1;
        const t = tick.current;
        let done = true;
        const next = Array.from(target).map((ch, i) => {
          if (ch === " ") return " ";
          const settleAt = spins + Math.round((i * perChar) / 45);
          if (t >= settleAt) return ch;
          done = false;
          return FLAP_CHARS[(t * 7 + i * 13) % FLAP_CHARS.length];
        }).join("");
        setShown(next);
        if (done) window.clearInterval(interval);
      }, 45);
    }, delay);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [target, delay, perChar, spins]);
  return shown;
}

/** Reveals text a few characters at a time, like it is being written. */
export function useTypewriter(text: string, { delay = 0, total = 3200 } = {}): string {
  const [count, setCount] = useState(prefersReducedMotion() ? text.length : 0);
  useEffect(() => {
    if (prefersReducedMotion() || !text) { setCount(text.length); return; }
    setCount(0);
    const step = Math.max(12, Math.min(38, total / Math.max(1, text.length)));
    let interval = 0;
    const timer = window.setTimeout(() => {
      interval = window.setInterval(() => {
        setCount((c) => {
          if (c >= text.length) { window.clearInterval(interval); return c; }
          return c + 1;
        });
      }, step);
    }, delay);
    return () => { window.clearTimeout(timer); window.clearInterval(interval); };
  }, [text, delay, total]);
  return text.slice(0, count);
}
