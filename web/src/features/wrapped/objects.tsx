import { useId, type CSSProperties, type ReactNode } from "react";
import { num } from "./copy.mjs";
import { useCountUp, useFlapText } from "./motion";

/** The words under every keepsake: a title, a line or two, and a scrawled aside. */
export function Words({ title, body, note }: { title: string; body: string; note?: string }) {
  return (
    <div className="w-words">
      {note ? <p className="w-note" aria-hidden="true">{note}</p> : null}
      <h2 className="w-title">{title}</h2>
      {body ? <p className="w-body">{body}</p> : null}
    </div>
  );
}

export function Count({ to, digits = 1, delay = 0, duration = 1400 }: { to: number; digits?: number; delay?: number; duration?: number }) {
  const value = useCountUp(to, { delay, duration });
  return <>{num(value, digits)}</>;
}

/** One row of a split-flap departures board, padded to `width` cells. */
export function FlapRow({ text, width, delay = 0, className = "" }: { text: string; width: number; delay?: number; className?: string }) {
  const padded = text.toUpperCase().slice(0, width).padEnd(width, " ");
  const shown = useFlapText(padded, { delay });
  return (
    <span className={`w-flap-row ${className}`} aria-label={text} role="text">
      {Array.from(shown).map((ch, i) => (
        <span key={i} className="w-flap-cell" aria-hidden="true">{ch === " " ? " " : ch}</span>
      ))}
    </span>
  );
}

export function Stamp({ children, tone = "hot", delay = 0, angle = -8 }: { children: ReactNode; tone?: "hot" | "cool" | "ink"; delay?: number; angle?: number }) {
  return (
    <span className={`w-stamp w-stamp-${tone}`} style={{ "--d": `${delay}ms`, "--a": `${angle}deg` } as CSSProperties}>
      {children}
    </span>
  );
}

export type TrophyTone = "gold" | "silver" | "bronze" | "ghost";

export function Trophy({ size = 56, tone = "gold" }: { size?: number; tone?: TrophyTone }) {
  const fill = tone === "gold" ? "#e8b923" : tone === "silver" ? "#c9ced6" : tone === "bronze" ? "#c07a3c" : "none";
  // Silver needs a firm outline to read on the light owner colors.
  const stroke = tone === "ghost" ? "currentColor" : tone === "silver" ? "#5b6472" : "rgba(0,0,0,.35)";
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className={`w-trophy w-trophy-${tone}`}>
      <path d="M18 8h28v10c0 10-6 18-14 18S18 28 18 18z" fill={fill} stroke={stroke} strokeWidth="2" strokeDasharray={tone === "ghost" ? "3 3" : undefined} />
      <path d="M18 12H9c0 9 5 14 11 14M46 12h9c0 9-5 14-11 14" fill="none" stroke={tone === "ghost" ? "currentColor" : fill} strokeWidth="3" strokeDasharray={tone === "ghost" ? "3 3" : undefined} />
      <path d="M28 36h8v8h-8zM20 46h24v8H20z" fill={fill} stroke={stroke} strokeWidth="2" strokeDasharray={tone === "ghost" ? "3 3" : undefined} />
    </svg>
  );
}

export interface BoardRow { name: string; score: number }

/** A stadium scoreboard: two teams, digits that tick up together. */
export function Scoreboard({ home, away, caption, duration = 2600, crack = false }: {
  home: BoardRow; away: BoardRow; caption?: string; duration?: number; crack?: boolean;
}) {
  return (
    <div className={`w-board${crack ? " w-board-cracked" : ""}`}>
      {caption ? <div className="w-board-caption">{caption}</div> : null}
      {[home, away].map((row, i) => (
        <div className="w-board-row" key={i}>
          <span className="w-board-name">{row.name}</span>
          <span className="w-board-score"><Count to={row.score} digits={2} duration={duration} delay={250} /></span>
        </div>
      ))}
      {crack ? (
        <svg className="w-crack" viewBox="0 0 300 120" preserveAspectRatio="none" aria-hidden="true">
          <polyline points="0,62 40,48 72,70 110,40 150,66 182,38 220,72 260,50 300,64" />
          <path d="M110 40L118 8M182 38L176 12" />
        </svg>
      ) : null}
    </div>
  );
}

interface PinArt { field: [string, string]; art: (id: string) => ReactNode }

/** One enamel-pin badge per manager card: gold rim, colored field, filled picture. */
const PINS: Record<string, PinArt> = {
  lucky: {
    field: ["#2fae63", "#0d5c32"],
    art: (id) => (<>
      <path d="M33 30v14a17 17 0 0 0 34 0V30" fill="none" stroke={`url(#${id}-gold)`} strokeWidth="11" strokeLinecap="round" />
      {[[33, 34], [34.5, 46], [40, 56], [60, 56], [65.5, 46], [67, 34]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.8" fill="#6b4a00" />)}
      <path d="M72 22l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fffbe0" />
    </>),
  },
  cursed: {
    field: ["#4b2a7a", "#140826"],
    art: () => (<>
      <path d="M66 20a11 11 0 1 0 9 17 9 9 0 1 1-9-17z" fill="#ffe27a" />
      <ellipse cx="50" cy="73" rx="17" ry="12" fill="#0b0b10" />
      <path d="M36 58l-2-16 9 8h14l9-8-2 16a16 15 0 0 1-28 0z" fill="#0b0b10" />
      <path d="M66 74c10-2 12 8 4 12" fill="none" stroke="#0b0b10" strokeWidth="4" strokeLinecap="round" />
      <ellipse cx="44" cy="56" rx="2.6" ry="3.4" fill="#ffd23f" /><ellipse cx="56" cy="56" rx="2.6" ry="3.4" fill="#ffd23f" />
    </>),
  },
  juggernaut: {
    field: ["#e0313f", "#7a0b1d"],
    art: (id) => (<>
      <path d="M26 64l-3-30 14 12 13-18 13 18 14-12-3 30z" fill={`url(#${id}-gold)`} stroke="#7a5200" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="26" y="63" width="48" height="9" rx="2" fill={`url(#${id}-gold)`} stroke="#7a5200" strokeWidth="1.5" />
      <circle cx="37" cy="67.5" r="2.6" fill="#2f7bff" /><circle cx="50" cy="67.5" r="3" fill="#1fbf6a" /><circle cx="63" cy="67.5" r="2.6" fill="#2f7bff" />
      <circle cx="50" cy="44" r="3.2" fill="#ff3355" />
    </>),
  },
  boom_bust: {
    field: ["#22335c", "#060b16"],
    art: () => (<>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6, c = ["#ff5d73", "#ffd23f", "#5ee7ff"][i % 3];
        return <g key={i}><line x1={50 + Math.cos(a) * 9} y1={46 + Math.sin(a) * 9} x2={50 + Math.cos(a) * 24} y2={46 + Math.sin(a) * 24} stroke={c} strokeWidth="3.4" strokeLinecap="round" /><circle cx={50 + Math.cos(a) * 28} cy={46 + Math.sin(a) * 28} r="2.4" fill={c} /></g>;
      })}
      <circle cx="50" cy="46" r="5" fill="#fff" />
      <path d="M44 82h12l-2-8h-8z" fill="#5a5f6b" />
    </>),
  },
  metronome: {
    field: ["#14a3a8", "#064649"],
    art: () => (<>
      <path d="M37 82l8-56h10l8 56z" fill="#a0612b" stroke="#5c3412" strokeWidth="1.5" />
      <path d="M41 78l5.5-38h7l5.5 38z" fill="#f3e2c4" />
      <path d="M50 74l13-32" stroke="#2a2a2a" strokeWidth="2.6" strokeLinecap="round" />
      <rect x="55" y="49" width="7" height="6" rx="1.5" transform="rotate(22 58.5 52)" fill="#ffd23f" stroke="#7a5200" />
      <rect x="35" y="80" width="30" height="5" rx="2" fill="#5c3412" />
    </>),
  },
  overthinker: {
    field: ["#7cd0ff", "#2f86c4"],
    art: () => (<>
      <g fill="#fff">
        <circle cx="40" cy="44" r="13" /><circle cx="55" cy="38" r="14" /><circle cx="66" cy="48" r="11" /><circle cx="50" cy="52" r="13" />
        <circle cx="34" cy="68" r="5" /><circle cx="28" cy="78" r="3" />
      </g>
      <text x="51" y="54" textAnchor="middle" fontFamily="Georgia, serif" fontWeight="700" fontSize="24" fill="#1d3d66">?</text>
    </>),
  },
  savant: {
    field: ["#3a5bdc", "#142a85"],
    art: () => (<>
      <path d="M50 24l32 14-32 14-32-14z" fill="#16181d" />
      <path d="M32 46v14c0 6 36 6 36 0V46l-18 8z" fill="#2a2d35" />
      <path d="M50 38l22 9v18" fill="none" stroke="#ffd23f" strokeWidth="2.4" />
      <path d="M69 65h6l1 10h-8z" fill="#ffd23f" />
      <circle cx="50" cy="38" r="2.4" fill="#ffd23f" />
    </>),
  },
  waiver_hawk: {
    field: ["#ffb35c", "#d9480f"],
    art: () => (<>
      <circle cx="68" cy="34" r="9" fill="#fff2c4" opacity=".85" />
      <path d="M12 50c12-6 22-8 30-4l8-8 8 8c8-4 18-2 30 4-12 0-20 4-26 12l-4 10h-16l-4-10c-6-8-14-12-26-12z" fill="#4a2a12" />
      <path d="M48 40h4l2 4h-8z" fill="#ffd23f" />
      <circle cx="51" cy="38.5" r="1.2" fill="#fff" />
    </>),
  },
  draft_guru: {
    field: ["#6d3fc0", "#26104f"],
    art: (id) => (<>
      <defs>
        <radialGradient id={`${id}-ball`} cx="40%" cy="35%" r="70%"><stop offset="0" stopColor="#f2e8ff" /><stop offset=".45" stopColor="#9b7bff" /><stop offset="1" stopColor="#3b1d8a" /></radialGradient>
      </defs>
      <circle cx="50" cy="45" r="21" fill={`url(#${id}-ball)`} />
      <path d="M41 36a12 12 0 0 1 9-5" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" opacity=".9" />
      <path d="M53 50l2 4 4 2-4 2-2 4-2-4-4-2 4-2z" fill="#fff" opacity=".8" />
      <path d="M34 72l4-8h24l4 8z" fill={`url(#${id}-gold)`} stroke="#7a5200" strokeWidth="1.2" />
      <rect x="30" y="72" width="40" height="6" rx="2" fill={`url(#${id}-gold)`} stroke="#7a5200" strokeWidth="1.2" />
    </>),
  },
  closer: {
    field: ["#4a4f5c", "#1c1f26"],
    art: () => (<>
      <rect x="46" y="17" width="8" height="7" rx="1.5" fill="#c9ced6" />
      <rect x="62" y="24" width="6" height="5" rx="1.5" transform="rotate(40 65 26)" fill="#c9ced6" />
      <circle cx="50" cy="52" r="25" fill="#c9ced6" /><circle cx="50" cy="52" r="20" fill="#fff" />
      {Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return <line key={i} x1={50 + Math.cos(a) * 16} y1={52 + Math.sin(a) * 16} x2={50 + Math.cos(a) * 19} y2={52 + Math.sin(a) * 19} stroke="#333" strokeWidth={i % 3 ? 1 : 2.2} />; })}
      <path d="M50 52l0-15" stroke="#e0313f" strokeWidth="2.6" strokeLinecap="round" /><path d="M50 52l8 5" stroke="#333" strokeWidth="2.4" strokeLinecap="round" />
      <circle cx="50" cy="52" r="2.6" fill="#e0313f" />
    </>),
  },
  heartbreak_kid: {
    field: ["#ff9cc0", "#c2185b"],
    art: () => (<>
      <path d="M48 76L24 52a13 13 0 0 1 22-15l2 3-4 9 6 7-5 8 3 12z" fill="#e0313f" transform="translate(-3 0) rotate(-6 48 76)" />
      <path d="M52 76l24-24a13 13 0 0 0-22-15l-2 3 4 9-6 7 5 8-3 12z" fill="#e0313f" transform="translate(3 0) rotate(6 52 76)" />
      <path d="M30 46a8 8 0 0 1 8-7" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".7" />
    </>),
  },
  free_fall: {
    field: ["#ffe066", "#e0a800"],
    art: () => (<>
      <rect x="22" y="30" width="10" height="44" rx="2" fill="#2b2d31" opacity=".25" />
      <rect x="36" y="42" width="10" height="32" rx="2" fill="#2b2d31" opacity=".25" />
      <rect x="50" y="56" width="10" height="18" rx="2" fill="#2b2d31" opacity=".25" />
      <path d="M24 26l16 14 10-6 16 20" fill="none" stroke="#d81e3a" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M58 58l14 4-2-15z" fill="#d81e3a" />
    </>),
  },
  glow_up: {
    field: ["#ff9a5c", "#c2185b"],
    art: () => (<>
      {Array.from({ length: 9 }, (_, i) => { const a = Math.PI + (i * Math.PI) / 8; return <line key={i} x1={50 + Math.cos(a) * 22} y1={66 + Math.sin(a) * 22} x2={50 + Math.cos(a) * 32} y2={66 + Math.sin(a) * 32} stroke="#ffe27a" strokeWidth="3.4" strokeLinecap="round" />; })}
      <path d="M32 66a18 18 0 0 1 36 0z" fill="#ffd23f" />
      <rect x="18" y="66" width="64" height="18" fill="#7a1240" />
      <path d="M50 76l-6 6h12z" fill="#ffd23f" opacity=".5" />
    </>),
  },
  treadmill: {
    field: ["#8aa4c2", "#3b5370"],
    art: () => (<>
      <path d="M50 52l-14 32M50 52l14 32" stroke="#2b2d31" strokeWidth="4" strokeLinecap="round" />
      <circle cx="50" cy="48" r="26" fill="none" stroke="#e6e9ee" strokeWidth="5" />
      <circle cx="50" cy="48" r="26" fill="none" stroke="#9aa3ad" strokeWidth="1.6" strokeDasharray="2 4.6" />
      {Array.from({ length: 6 }, (_, i) => { const a = (i * Math.PI) / 3; return <line key={i} x1="50" y1="48" x2={50 + Math.cos(a) * 24} y2={48 + Math.sin(a) * 24} stroke="#c4cad2" strokeWidth="1.6" />; })}
      <circle cx="50" cy="48" r="3" fill="#e6e9ee" />
      <ellipse cx="50" cy="64" rx="10" ry="6.5" fill="#d9a066" />
      <circle cx="58" cy="60" r="5" fill="#d9a066" /><circle cx="57" cy="55" r="2.2" fill="#f2c9a0" />
      <circle cx="60" cy="59.5" r="1.1" fill="#1b1b1b" />
      <path d="M64 51c1 3 3 3 3 5a2 2 0 0 1-4 0c0-2 1-3 1-5z" fill="#7fd3ff" />
    </>),
  },
  first_out: {
    field: ["#b3122e", "#5c0614"],
    art: (id) => (<>
      <path d="M30 44c6 18 34 18 40 0" fill="none" stroke="#e0313f" strokeWidth="6" strokeLinecap="round" />
      <path d="M30 44c6 18 34 18 40 0" fill="none" stroke="#ff8a9b" strokeWidth="1.5" strokeDasharray="3 5" strokeLinecap="round" />
      {[28, 72].map((x) => (<g key={x}>
        <rect x={x - 3} y="40" width="6" height="36" rx="2" fill={`url(#${id}-gold)`} />
        <circle cx={x} cy="38" r="5" fill={`url(#${id}-gold)`} />
        <ellipse cx={x} cy="78" rx="9" ry="3.5" fill={`url(#${id}-gold)`} />
      </g>))}
    </>),
  },
  grinder: {
    field: ["#a86b3c", "#4a2a12"],
    art: () => (<>
      <path d="M40 22c-4 5 4 7 0 12M50 20c-4 5 4 7 0 12M60 22c-4 5 4 7 0 12" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" opacity=".8" />
      <path d="M64 46h4a9 9 0 0 1 0 18h-4" fill="none" stroke="#f6f0dc" strokeWidth="5" />
      <path d="M32 40h34v26a10 10 0 0 1-10 10H42a10 10 0 0 1-10-10z" fill="#f6f0dc" />
      <rect x="32" y="50" width="34" height="8" fill="#e0313f" />
      <ellipse cx="49" cy="40" rx="17" ry="3.5" fill="#5c3412" />
    </>),
  },
  long_winter: {
    field: ["#9fd8ff", "#2f6fa8"],
    art: () => (<>
      {Array.from({ length: 6 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 60} 50 46)`} stroke="#fff" strokeWidth="3.6" strokeLinecap="round">
          <line x1="50" y1="46" x2="50" y2="22" /><line x1="50" y1="30" x2="44" y2="25" /><line x1="50" y1="30" x2="56" y2="25" />
        </g>
      ))}
      <circle cx="50" cy="46" r="4" fill="#fff" />
      <path d="M14 76c12-6 24-6 36-2s24 4 36-2v20H14z" fill="#fff" />
    </>),
  },
  wild_card: {
    field: ["#1f8a4c", "#0b4a28"],
    art: () => (<>
      <rect x="30" y="22" width="34" height="48" rx="4" fill="#fff" transform="rotate(-10 47 46)" />
      <rect x="38" y="28" width="34" height="48" rx="4" fill="#fff" stroke="#d0d0d0" transform="rotate(8 55 52)" />
      <path d="M55 40l4 9 10 1-7 7 2 10-9-5-9 5 2-10-7-7 10-1z" fill="#e0313f" transform="rotate(8 55 52)" />
    </>),
  },
};

export function Emblem({ kind }: { kind: string }) {
  const pin = PINS[kind] ?? PINS.grinder;
  const id = `pin${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg viewBox="0 0 100 100" className="w-emblem" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-gold`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fff1a8" /><stop offset=".45" stopColor="#e8b923" /><stop offset="1" stopColor="#9a6a00" />
        </linearGradient>
        <radialGradient id={`${id}-field`} cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor={pin.field[0]} /><stop offset="1" stopColor={pin.field[1]} />
        </radialGradient>
        <clipPath id={`${id}-clip`}><circle cx="50" cy="50" r="40" /></clipPath>
      </defs>
      <circle cx="50" cy="52" r="47" fill="rgba(0,0,0,.25)" />
      <circle cx="50" cy="50" r="47" fill={`url(#${id}-gold)`} />
      <circle cx="50" cy="50" r="41.5" fill="#5a3d00" />
      <circle cx="50" cy="50" r="40" fill={`url(#${id}-field)`} />
      <g clipPath={`url(#${id}-clip)`}>{pin.art(id)}</g>
      <path d="M20 36a32 32 0 0 1 40-24" fill="none" stroke="#fff" strokeWidth="5" strokeLinecap="round" opacity=".22" />
    </svg>
  );
}
