import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Vehicle } from "./vehicles";

/** Scene size in SVG units. Everything below is drawn in this space. */
export const W = 2000, H = 760;
const ROAD = "M 30 560 C 250 560 340 382 560 382 S 830 566 1010 546 S 1230 330 1430 342 S 1700 520 1900 470 L 1985 452";
const COURSE_SCALE = 0.92, STRIP_SCALE = 0.6;
const STRIP = { x0: 360, x1: 1880, y0: 150, lane: 48 };

export type CarTarget =
  | { kind: "course"; wins: number; lane: number; back: number; shoulder: boolean }
  | { kind: "strip"; p: number; lane: number };

export interface TrackCar {
  id: string;
  label: string;          // accessible name
  tag: string;
  seed: number;
  target: CarTarget;
  wrecked: boolean;
  result: "W" | "L" | "T" | null;   // result in the week being shown, for effects
  moved: number;          // seeds gained (+) or lost (−) since the previous week shown
  lift?: number;          // extra height for the flag so neighbours' flags don't collide
  zone: "bye" | "in" | "out";
}

interface Pose { x: number; y: number; a: number; s: number; u: number | null; off: number }

interface Props {
  cars: TrackCar[];
  mode: "standings" | "odds";
  maxWins: number;
  focusId: string | null;
  onFocus: (id: string) => void;
  calm: boolean;
  stepKey: string;        // changes whenever the shown week/mode changes, to replay effects
  bubble: [string, string] | null;   // last team in and first team out
  zoom: boolean;
  oddsLabels: { id: string; name: string; value: string; lane: number }[];
  caption: string;
}

/** A sampled centre line so positions along the road are cheap to look up. */
function useRoad() {
  const ref = useRef<SVGPathElement>(null);
  const [lut, setLut] = useState<{ len: number; pts: Float32Array } | null>(null);
  useLayoutEffect(() => {
    const path = ref.current;
    if (!path || typeof path.getTotalLength !== "function") return;
    const len = path.getTotalLength(), N = 800, pts = new Float32Array((N + 1) * 2);
    for (let i = 0; i <= N; i++) { const p = path.getPointAtLength((len * i) / N); pts[i * 2] = p.x; pts[i * 2 + 1] = p.y; }
    setLut({ len, pts });
  }, []);
  return { ref, lut };
}

function pointOnRoad(lut: { len: number; pts: Float32Array }, u: number, off: number) {
  const N = lut.pts.length / 2 - 1;
  const f = Math.max(0, Math.min(N - 1e-6, (u / lut.len) * N)), i = Math.floor(f), t = f - i;
  const x0 = lut.pts[i * 2], y0 = lut.pts[i * 2 + 1], x1 = lut.pts[i * 2 + 2], y1 = lut.pts[i * 2 + 3];
  const ang = Math.atan2(y1 - y0, x1 - x0);
  const x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
  return { x: x - Math.sin(ang) * off, y: y + Math.cos(ang) * off, a: (ang * 180) / Math.PI };
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const RaceTrack = memo(function RaceTrack(props: Props) {
  const { cars, mode, maxWins, focusId, onFocus, calm, stepKey, bubble, zoom, oddsLabels, caption } = props;
  const { ref: roadRef, lut } = useRoad();
  const carEls = useRef(new Map<string, SVGGElement>());
  const labelEls = useRef(new Map<string, SVGGElement>());
  const poses = useRef(new Map<string, Pose>());
  const svgRef = useRef<SVGSVGElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const camera = useRef({ x: 0, y: 0, w: W, h: H });
  const [bubbleBox, setBubbleBox] = useState<{ x: number; y: number; rx: number; ry: number } | null>(null);

  // Where each car should end up.
  const targets = useMemo(() => {
    const out = new Map<string, Pose>();
    if (!lut) return out;
    const u0 = 150, u1 = lut.len - 110;
    for (const car of cars) {
      if (car.target.kind === "course") {
        const t = car.target;
        const u = u0 + (Math.min(t.wins, maxWins) / Math.max(1, maxWins)) * (u1 - u0) - t.back;
        const off = t.shoulder ? 100 : t.lane;
        const p = pointOnRoad(lut, u, off);
        out.set(car.id, { ...p, s: COURSE_SCALE, u, off });
      } else {
        const t = car.target;
        out.set(car.id, { x: STRIP.x0 + t.p * (STRIP.x1 - STRIP.x0), y: STRIP.y0 + t.lane * STRIP.lane + 44, a: 0, s: STRIP_SCALE, u: null, off: 0 });
      }
    }
    return out;
  }, [cars, lut, maxWins]);

  // Tween every car from where it is to where it's going, along the road when both ends are on it.
  useEffect(() => {
    if (!lut) return;
    const from = new Map<string, Pose>();
    const lifts = new Map(cars.map(c => [c.id, c.target.kind === "course" ? c.lift ?? 0 : 0]));
    for (const [id, to] of targets) from.set(id, poses.current.get(id) ?? to);
    const apply = (id: string, p: Pose, moving: boolean) => {
      poses.current.set(id, p);
      const el = carEls.current.get(id), label = labelEls.current.get(id);
      if (el) { el.setAttribute("transform", `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${p.a.toFixed(2)}) scale(${p.s})`); el.classList.toggle("pr-moving", moving); }
      if (label) label.setAttribute("transform", `translate(${p.x.toFixed(1)} ${(p.y - 64 * p.s - 14 - (lifts.get(id) ?? 0)).toFixed(1)})`);
    };
    const duration = calm ? 0 : 1300;
    if (!duration) { for (const [id, to] of targets) apply(id, to, false); return; }
    let frame = 0; const start = performance.now();
    const tick = (now: number) => {
      const raw = Math.min(1, (now - start) / duration), k = ease(raw);
      for (const [id, to] of targets) {
        const a = from.get(id)!;
        if (a.u != null && to.u != null) {
          const u = a.u + (to.u - a.u) * k, off = a.off + (to.off - a.off) * k;
          const p = pointOnRoad(lut, u, off);
          apply(id, { ...p, s: a.s + (to.s - a.s) * k, u, off }, raw < 1 && Math.abs(to.u - a.u) > 1);
        } else {
          let da = to.a - a.a; if (da > 180) da -= 360; if (da < -180) da += 360;
          apply(id, { x: a.x + (to.x - a.x) * k, y: a.y + (to.y - a.y) * k, a: a.a + da * k, s: a.s + (to.s - a.s) * k,
            u: raw < 1 ? null : to.u, off: to.off }, raw < 1);
        }
      }
      if (raw < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targets, lut, calm]);

  // The playoff bubble wraps the last team in and the first team out.
  useEffect(() => {
    if (!bubble || mode !== "standings") { setBubbleBox(null); return; }
    const a = targets.get(bubble[0]), b = targets.get(bubble[1]);
    if (!a || !b) { setBubbleBox(null); return; }
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2 - 18;
    setBubbleBox({ x, y, rx: Math.max(86, Math.abs(a.x - b.x) / 2 + 70), ry: Math.max(62, Math.abs(a.y - b.y) / 2 + 52) });
  }, [bubble, targets, mode]);

  // Camera: wide shot, or follow the focused car.
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    // Narrow screens already scroll to the car, so the camera stays wide there.
    const box = scrollRef.current, scrolls = !!box && box.scrollWidth > box.clientWidth + 4;
    const focus = focusId && !scrolls ? targets.get(focusId) : null;
    const to = zoom && focus
      ? { w: 980, h: 980 * (H / W), x: 0, y: 0 }
      : { x: 0, y: 0, w: W, h: H };
    if (zoom && focus) { to.x = Math.max(0, Math.min(W - to.w, focus.x - to.w / 2)); to.y = Math.max(0, Math.min(H - to.h, focus.y - to.h * 0.58)); }
    const from = { ...camera.current }, duration = calm ? 0 : 900, start = performance.now();
    let frame = 0;
    const set = (c: typeof from) => { camera.current = c; svg.setAttribute("viewBox", `${c.x.toFixed(1)} ${c.y.toFixed(1)} ${c.w.toFixed(1)} ${c.h.toFixed(1)}`); };
    if (!duration) { set(to); return; }
    const tick = (now: number) => {
      const k = ease(Math.min(1, (now - start) / duration));
      set({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, w: from.w + (to.w - from.w) * k, h: from.h + (to.h - from.h) * k });
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [zoom, focusId, targets, calm]);

  const markers = useMemo(() => {
    if (!lut) return [];
    const u0 = 150, u1 = lut.len - 110;
    return Array.from({ length: maxWins + 1 }, (_, w) => ({ w, ...pointOnRoad(lut, u0 + (w / Math.max(1, maxWins)) * (u1 - u0), -62) }));
  }, [lut, maxWins]);

  // On narrow screens the course scrolls sideways: keep the focused car, or the bubble, in view.
  const anchorId = mode === "odds" ? null : focusId ?? bubble?.[0] ?? null;
  useEffect(() => {
    const box = scrollRef.current, svg = svgRef.current;
    if (!box || !svg || box.scrollWidth <= box.clientWidth + 4) return;
    if (!anchorId) { box.scrollTo({ left: 0 }); return; }
    const t = targets.get(anchorId);
    if (!t) return;
    const scale = svg.clientWidth / W;
    box.scrollTo({ left: Math.max(0, t.x * scale - box.clientWidth / 2), behavior: calm ? "auto" : "smooth" });
  }, [anchorId, targets, calm]);

  const onKey = (id: string) => (e: KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onFocus(id); } };
  const odds = mode === "odds";
  const ordered = [...cars].sort((a, b) => (a.id === focusId ? 1 : 0) - (b.id === focusId ? 1 : 0));

  return (
    <figure className={`pr-track ${odds ? "is-odds" : "is-standings"}`} aria-label={caption}>
      <div className="pr-track-scroll" ref={scrollRef}>
        <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="pr-track-svg" role="group" aria-label={caption}>
          <defs>
            <pattern id="pr-halftone" width="9" height="9" patternUnits="userSpaceOnUse">
              <circle cx="4.5" cy="4.5" r="1.25" fill="#1a1a1a" opacity="0.16" />
            </pattern>
            <pattern id="pr-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="#1a1a1a" strokeWidth="1.4" opacity="0.5" />
            </pattern>
            <pattern id="pr-checker" width="20" height="20" patternUnits="userSpaceOnUse">
              <rect width="20" height="20" fill="#f6efdf" /><rect width="10" height="10" fill="#1a1a1a" /><rect x="10" y="10" width="10" height="10" fill="#1a1a1a" />
            </pattern>
          </defs>

          {/* ---- Backdrop: poster sky, sunburst, mesas ---- */}
          <g className="pr-scenery" aria-hidden="true">
            <rect width={W} height={H} fill="#efe6d2" />
            <g transform="translate(1530 318)">
              {Array.from({ length: 18 }, (_, i) => (
                <path key={i} d="M0 0 L-60 -900 L60 -900 Z" fill={i % 2 ? "#e7d6b2" : "#efe6d2"} transform={`rotate(${i * 20 - 90})`} />
              ))}
              <circle r="150" fill="#8b1a1a" />
              <circle r="150" fill="url(#pr-halftone)" />
            </g>
            <path d="M0 300 L120 250 L190 270 L260 196 L330 214 L380 170 L470 250 L560 232 L640 286 L760 260 L820 214 L900 226 L980 280 L1100 292 L1180 240 L1260 252 L1330 300 L2000 300 L2000 330 L0 330 Z"
              fill="#c9b48e" stroke="#1a1a1a" strokeWidth="3" strokeLinejoin="round" />
            <path d="M0 300 L120 250 L190 270 L260 196 L330 214 L380 170 L470 250 L560 232 L640 286 L760 260 L820 214 L900 226 L980 280 L1100 292 L1180 240 L1260 252 L1330 300 L2000 300 L2000 330 L0 330 Z" fill="url(#pr-hatch)" />
            <rect y="318" width={W} height={H - 318} fill="#e4d4b2" />
            <rect y="318" width={W} height={H - 318} fill="url(#pr-halftone)" />
            <line x1="0" y1="318" x2={W} y2="318" stroke="#1a1a1a" strokeWidth="3" />
            {/* Title placard */}
            <g transform="translate(70 70) rotate(-4)">
              <rect x="0" y="0" width="520" height="118" fill="#f6efdf" stroke="#1a1a1a" strokeWidth="5" />
              <rect x="10" y="10" width="500" height="98" fill="none" stroke="#8b1a1a" strokeWidth="2" />
              <text x="260" y="56" textAnchor="middle" className="pr-scene-title">GRAND PRIX OF</text>
              <text x="260" y="96" textAnchor="middle" className="pr-scene-title pr-scene-title-big">MILD DISAPPOINTMENT</text>
            </g>
            {/* Billboards */}
            <g transform="translate(700 168)">
              <line x1="30" y1="60" x2="30" y2="150" stroke="#1a1a1a" strokeWidth="6" /><line x1="190" y1="60" x2="190" y2="150" stroke="#1a1a1a" strokeWidth="6" />
              <rect width="220" height="70" fill="#1a1a1a" /><rect x="5" y="5" width="210" height="60" fill="#f6efdf" />
              <text x="110" y="32" textAnchor="middle" className="pr-sign">LINEUPS LOCK</text>
              <text x="110" y="56" textAnchor="middle" className="pr-sign pr-sign-red">SUNDAY 1 PM</text>
            </g>
            <g transform="translate(1100 200)">
              <line x1="80" y1="56" x2="80" y2="118" stroke="#1a1a1a" strokeWidth="6" />
              <rect width="160" height="60" fill="#8b1a1a" stroke="#1a1a1a" strokeWidth="4" />
              <text x="80" y="27" textAnchor="middle" className="pr-sign pr-sign-cream">FFBFFL</text>
              <text x="80" y="49" textAnchor="middle" className="pr-sign pr-sign-cream pr-sign-small">EST. 2019 · NO REFUNDS</text>
            </g>
            {/* Cacti */}
            {[[300, 470], [880, 680], [1290, 470], [1640, 690], [60, 700]].map(([x, y], i) => (
              <g key={i} transform={`translate(${x} ${y}) scale(${i % 2 ? 0.8 : 1})`}>
                <path d="M0 0 V-80 Q0 -96 12 -96 Q24 -96 24 -80 V0 Z M24 -50 H38 Q48 -50 48 -62 V-76 Q48 -84 41 -84 Q34 -84 34 -76 V-64 H24 Z M0 -36 H-14 Q-24 -36 -24 -48 V-58 Q-24 -66 -17 -66 Q-10 -66 -10 -58 V-50 H0 Z"
                  fill="#5d7752" stroke="#1a1a1a" strokeWidth="3.5" strokeLinejoin="round" />
              </g>
            ))}
            {/* Bubble Bluff: a sign at the low turn, where the playoff line usually sits */}
            <g transform="translate(1170 660) rotate(6)">
              <line x1="0" y1="-10" x2="0" y2="70" stroke="#1a1a1a" strokeWidth="5" />
              <path d="M-50 -34 L0 -70 L50 -34 L0 2 Z" fill="#f0b423" stroke="#1a1a1a" strokeWidth="4" />
              <text x="0" y="-40" textAnchor="middle" className="pr-sign pr-sign-small">BUBBLE</text>
              <text x="0" y="-23" textAnchor="middle" className="pr-sign pr-sign-small">BLUFF</text>
            </g>
            <path d="M620 760 L660 690 Q760 650 860 680 L930 640 Q1010 660 1060 700 L1100 760 Z" fill="#b99c74" stroke="#1a1a1a" strokeWidth="3.5" strokeLinejoin="round" />
            <path d="M620 760 L660 690 Q760 650 860 680 L930 640 Q1010 660 1060 700 L1100 760 Z" fill="url(#pr-hatch)" />
            {/* Grandstand */}
            <g transform="translate(1440 560)">
              <path d="M0 120 L40 40 L330 40 L370 120 Z" fill="#f6efdf" stroke="#1a1a1a" strokeWidth="4" />
              {Array.from({ length: 3 }, (_, r) => Array.from({ length: 17 }, (_, c) => (
                <circle key={`${r}-${c}`} cx={60 + c * 16 + r * 6} cy={62 + r * 18} r="5" fill={["#8b1a1a", "#1a1a1a", "#f0b423", "#3f6f8f"][(r * 7 + c) % 4]} />
              )))}
              <rect x="20" y="16" width="330" height="26" fill="#8b1a1a" stroke="#1a1a1a" strokeWidth="4" />
              <text x="185" y="35" textAnchor="middle" className="pr-sign pr-sign-cream pr-sign-small">THE CHEAP SEATS</text>
            </g>
          </g>

          {/* ---- The road ---- */}
          <g className="pr-course" aria-hidden="true">
            <path d={ROAD} fill="none" stroke="#1a1a1a" strokeWidth="132" strokeLinecap="round" />
            <path d={ROAD} fill="none" stroke="#3a3330" strokeWidth="122" strokeLinecap="round" />
            <path d={ROAD} fill="none" stroke="#f6efdf" strokeWidth="4" strokeDasharray="34 26" />
            <path ref={roadRef} d={ROAD} fill="none" stroke="none" />
            {markers.map(m => (
              <g key={m.w} transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`}>
                <line x1="0" y1="0" x2="0" y2="-26" stroke="#1a1a1a" strokeWidth="3" />
                <rect x="-17" y="-48" width="34" height="24" rx="3" fill={m.w === maxWins ? "#8b1a1a" : "#f6efdf"} stroke="#1a1a1a" strokeWidth="2.5" />
                <text y="-30" textAnchor="middle" className={`pr-marker ${m.w === maxWins ? "is-last" : ""}`}>{m.w}</text>
              </g>
            ))}
            {/* Finish: perfect season */}
            {markers.length ? (() => { const m = markers[markers.length - 1]; return (
              <g transform={`translate(${m.x.toFixed(1)} ${m.y.toFixed(1)})`}>
                <line x1="30" y1="40" x2="30" y2="-170" stroke="#1a1a1a" strokeWidth="6" />
                <path d="M30 -170 Q70 -180 100 -168 Q130 -156 160 -166 L160 -110 Q130 -100 100 -112 Q70 -124 30 -114 Z" fill="url(#pr-checker)" stroke="#1a1a1a" strokeWidth="3" className="pr-flag" />
                <text x="96" y="-190" textAnchor="middle" className="pr-sign pr-sign-small">PERFECT SEASON</text>
              </g>
            ); })() : null}
          </g>

          {/* ---- The odds drag strip ---- */}
          <g className="pr-strip" aria-hidden="true">
            <rect x={STRIP.x0 - 330} y={STRIP.y0 - 70} width={STRIP.x1 - STRIP.x0 + 430} height={STRIP.lane * 12 + 110} fill="#f6efdf" stroke="#1a1a1a" strokeWidth="5" />
            <rect x={STRIP.x0 - 10} y={STRIP.y0} width={STRIP.x1 - STRIP.x0 + 20} height={STRIP.lane * 12} fill="#2f2a27" />
            {Array.from({ length: 13 }, (_, i) => <line key={i} x1={STRIP.x0 - 10} x2={STRIP.x1 + 10} y1={STRIP.y0 + i * STRIP.lane} y2={STRIP.y0 + i * STRIP.lane} stroke="#f6efdf" strokeWidth="2" strokeDasharray={i % 12 ? "18 14" : undefined} />)}
            {[0, 0.25, 0.5, 0.75, 1].map(p => (
              <g key={p} transform={`translate(${STRIP.x0 + p * (STRIP.x1 - STRIP.x0)} ${STRIP.y0})`}>
                <line y1="-10" y2={STRIP.lane * 12 + 10} stroke={p === 1 ? "#8b1a1a" : "#f6efdf"} strokeWidth={p === 1 ? 8 : 1.5} opacity={p === 1 ? 1 : 0.55} />
                <text y="-20" textAnchor="middle" className="pr-sign pr-sign-small">{Math.round(p * 100)}%</text>
              </g>
            ))}
            <rect x={STRIP.x1 + 4} y={STRIP.y0} width="20" height={STRIP.lane * 12} fill="url(#pr-checker)" />
            <text x={STRIP.x0 - 320} y={STRIP.y0 - 30} className="pr-sign">THE ODDS DRAG STRIP</text>
            <text x={STRIP.x1} y={STRIP.y0 - 44} textAnchor="end" className="pr-sign pr-sign-small pr-sign-red">CHANCE OF A PLAYOFF SPOT →</text>
            {oddsLabels.map(l => (
              <g key={l.id} transform={`translate(${STRIP.x0 - 320} ${STRIP.y0 + l.lane * STRIP.lane + 31})`}>
                <text className="pr-lane-label">{l.name.length > 22 ? `${l.name.slice(0, 21)}…` : l.name}</text>
                <text x="300" textAnchor="end" className="pr-lane-value">{l.value}</text>
              </g>
            ))}
          </g>

          {bubbleBox ? (
            <g className="pr-bubble" aria-hidden="true" key={`b-${stepKey}`}>
              <ellipse cx={bubbleBox.x} cy={bubbleBox.y} rx={bubbleBox.rx} ry={bubbleBox.ry} />
              <path d={`M ${bubbleBox.x - bubbleBox.rx * 0.55} ${bubbleBox.y - bubbleBox.ry * 0.55} q ${bubbleBox.rx * 0.2} -${bubbleBox.ry * 0.3} ${bubbleBox.rx * 0.45} -${bubbleBox.ry * 0.36}`} className="pr-bubble-shine" />
              <text x={bubbleBox.x} y={bubbleBox.y + bubbleBox.ry + 26} textAnchor="middle" className="pr-bubble-label">THE BUBBLE</text>
            </g>
          ) : null}

          {/* ---- Cars ---- */}
          <g className="pr-cars" style={{ visibility: lut ? "visible" : "hidden" }}>
            {ordered.map(car => (
              <g key={car.id} ref={el => { if (el) carEls.current.set(car.id, el); else carEls.current.delete(car.id); }}
                className={`pr-car ${car.id === focusId ? "is-focus" : ""} ${focusId && car.id !== focusId ? "is-dim" : ""} zone-${car.zone}`}
                tabIndex={0} role="button" aria-label={car.label} aria-pressed={car.id === focusId}
                onClick={() => onFocus(car.id)} onKeyDown={onKey(car.id)}>
                <ellipse className="pr-spot" cx="0" cy="2" rx="78" ry="16" />
                <g key={`fx-${stepKey}`} className={`pr-fx pr-fx-${car.result ?? "none"}`} aria-hidden="true">
                  <circle cx="-70" cy="-10" r="16" /><circle cx="-92" cy="-20" r="12" /><circle cx="-80" cy="-34" r="9" />
                </g>
                <CarArt id={car.id} label={car.label} wrecked={car.wrecked} />
              </g>
            ))}
          </g>
          <g className="pr-labels" aria-hidden="true" style={{ visibility: lut ? "visible" : "hidden" }}>
            {ordered.map(car => (
              <g key={car.id} ref={el => { if (el) labelEls.current.set(car.id, el); else labelEls.current.delete(car.id); }}
                className={`pr-flagtag zone-${car.zone} ${focusId && car.id !== focusId ? "is-dim" : ""}`}>
                <rect x="-31" y="-15" width="62" height="20" rx="3" />
                <text y="0" textAnchor="middle">{car.seed}·{car.tag}</text>
                {car.moved ? <text key={`m-${stepKey}`} x="36" y="0" className={`pr-moved ${car.moved > 0 ? "up" : "down"}`}>{car.moved > 0 ? `▲${car.moved}` : `▼${-car.moved}`}</text> : null}
              </g>
            ))}
          </g>
        </svg>
      </div>
    </figure>
  );
});

const CarArt = memo(function CarArt({ id, label, wrecked }: { id: string; label: string; wrecked: boolean }) {
  return <Vehicle ownerId={id} label={label} wrecked={wrecked} />;
});
