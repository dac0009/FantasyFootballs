import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "./motion";
import type { Theme } from "./themes";
import { themeStyle } from "./themes";

export interface PlayerScene {
  key: string;
  label: string;
  /** Milliseconds before moving on; null waits for a tap. */
  duration: number | null;
  render: () => ReactNode;
}

/**
 * Full-screen, tap-through story player. Tap the right side for next, the
 * left side for back, hold anywhere to pause. Arrow keys and space work too.
 */
export function Player({ scenes, theme, title, onClose, startAt = 0, notice }: {
  scenes: PlayerScene[]; theme: Theme; title: string; onClose: () => void; startAt?: number; notice?: string;
}) {
  const [rawIndex, setIndex] = useState(Math.min(startAt, scenes.length - 1));
  // The list can shrink while open (e.g. a letter disappears), so never point past its end.
  const index = Math.max(0, Math.min(rawIndex, scenes.length - 1));
  const frameRef = useRef<HTMLDivElement>(null);
  const [paused, setPaused] = useState(false);
  const [progress, setProgress] = useState(0);
  const elapsed = useRef(0);
  const held = useRef<{ at: number; x: number } | null>(null);
  const holdTimer = useRef(0);
  const scene = scenes[index];

  const go = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(scenes.length - 1, next));
    elapsed.current = 0;
    setProgress(0);
    setIndex(clamped);
  }, [scenes.length]);

  // Advance on a clock that stops while paused or while the tab is hidden.
  useEffect(() => {
    const duration = scene?.duration;
    if (!duration || paused) return;
    let frame = 0, last = performance.now();
    const tick = (t: number) => {
      // Browsers stop animation frames in background tabs, so the first frame
      // back would carry the whole time away. Cap each step.
      if (!document.hidden) elapsed.current += Math.min(100, t - last);
      last = t;
      const p = Math.min(1, elapsed.current / duration);
      setProgress(p);
      if (p >= 1) { if (index < scenes.length - 1) go(index + 1); return; }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [scene, paused, index, scenes.length, go]);

  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      const onControl = (e.target as HTMLElement | null)?.closest?.("button, a, input, textarea");
      if (e.key === "ArrowRight") { e.preventDefault(); go(index + 1); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); go(index - 1); }
      else if (e.key === " " && !onControl) { e.preventDefault(); setPaused((p) => !p); }
      else if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = before; window.removeEventListener("keydown", onKey); };
  }, [index, go, onClose]);

  function down(e: React.PointerEvent) {
    if ((e.target as HTMLElement).closest("button, a, input, textarea")) return;
    held.current = { at: performance.now(), x: e.clientX };
    window.clearTimeout(holdTimer.current);
    holdTimer.current = window.setTimeout(() => setPaused(true), 220);
  }
  function up(e: React.PointerEvent) {
    window.clearTimeout(holdTimer.current);
    const start = held.current;
    held.current = null;
    if (!start) return;
    if (performance.now() - start.at > 220) { setPaused(false); return; }
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    if (start.x - rect.left < rect.width * 0.3) go(index - 1);
    else go(index + 1);
  }

  // Move focus into the player so keyboard and screen-reader users start here.
  useEffect(() => { frameRef.current?.focus({ preventScroll: true }); }, []);

  const reduced = prefersReducedMotion();
  return (
    <div className={`w-player${reduced ? " is-reduced" : ""}${paused ? " is-paused" : ""}`} style={themeStyle(theme)}
      role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-frame" ref={frameRef} tabIndex={-1} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { window.clearTimeout(holdTimer.current); held.current = null; setPaused(false); }}
        onContextMenu={(e) => e.preventDefault()}>
        <div className="w-progress" aria-hidden="true">
          {scenes.map((s, i) => (
            <span key={s.key}><i style={{ transform: `scaleX(${i < index ? 1 : i > index ? 0 : s.duration ? progress : 1})` }} /></span>
          ))}
        </div>
        <div className="w-chrome">
          <span className="w-chrome-title">{title}</span>
          <button type="button" className="w-icon-button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play" : "Pause"}>
            {paused ? <svg viewBox="0 0 24 24"><path d="M7 4l13 8-13 8z" /></svg> : <svg viewBox="0 0 24 24"><path d="M6 4h4v16H6zM14 4h4v16h-4z" /></svg>}
          </button>
          <button type="button" className="w-icon-button" onClick={onClose} aria-label="Close Wrapped">
            <svg viewBox="0 0 24 24"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
        <div className="w-scene-host" key={scene.key}>{scene.render()}</div>
        {notice ? <p className="w-notice" role="status">{notice}</p> : null}
        <p className="w-sr" aria-live="polite">{`${index + 1} of ${scenes.length}: ${scene.label}`}</p>
        <div className="w-nav-hints">
          <button type="button" className="w-nav-button" onClick={() => go(index - 1)} disabled={index === 0}>Back</button>
          <button type="button" className="w-nav-button" onClick={() => go(index + 1)} disabled={index === scenes.length - 1}>Next</button>
        </div>
      </div>
    </div>
  );
}
