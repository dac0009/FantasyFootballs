import type { CSSProperties, ReactNode } from "react";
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

/** Small emblem per manager type, drawn with simple strokes. */
export function Emblem({ kind }: { kind: string }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 5, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  const shapes: Record<string, ReactNode> = {
    lucky: <path {...common} d="M30 86V44a20 20 0 0 1 40 0v42M22 86h16M62 86h16" />,
    cursed: <><path {...common} d="M28 80c0-24 8-38 22-38s22 14 22 38z" /><path {...common} d="M34 48l-6-22 16 12M66 48l6-22-16 12" /><circle cx="42" cy="58" r="3" fill="currentColor" /><circle cx="58" cy="58" r="3" fill="currentColor" /></>,
    juggernaut: <path {...common} d="M22 76l8-40 20 22 20-22 8 40z" />,
    boom_bust: <path {...common} d="M50 14v18M50 68v18M14 50h18M68 50h18M25 25l12 12M63 63l12 12M75 25L63 37M37 63L25 75" />,
    metronome: <><path {...common} d="M34 86l12-68h8l12 68z" /><path {...common} d="M50 72l16-38" /></>,
    overthinker: <><circle {...common} cx="50" cy="44" r="24" /><path {...common} d="M38 80a6 6 0 1 0 0.1 0M28 90a3 3 0 1 0 .1 0" /></>,
    savant: <path {...common} d="M50 14l10 24 26 2-20 16 7 26-23-14-23 14 7-26-20-16 26-2z" />,
    waiver_hawk: <path {...common} d="M10 50c18-4 28-16 40-30 12 14 22 26 40 30-14 2-26 8-40 24C36 58 24 52 10 50z" />,
    draft_guru: <><circle {...common} cx="50" cy="50" r="30" /><circle {...common} cx="50" cy="50" r="10" /></>,
    closer: <><path {...common} d="M30 22h40M30 78h40M34 22c0 18 32 22 32 56M66 22c0 18-32 22-32 56" /></>,
    heartbreak_kid: <path {...common} d="M50 84L18 50a18 18 0 0 1 32-22 18 18 0 0 1 32 22zM50 30l-6 18 10 8-6 18" />,
    free_fall: <path {...common} d="M20 20h20v20h20v20h20v20M70 64l10 16 10-16" />,
    glow_up: <path {...common} d="M20 80h20V60h20V40h20V20M64 28l16-8-2 18" />,
    grinder: <><circle {...common} cx="50" cy="50" r="22" /><path {...common} d="M50 14v12M50 74v12M14 50h12M74 50h12M24 24l9 9M67 67l9 9M76 24l-9 9M33 67l-9 9" /></>,
  };
  return <svg viewBox="0 0 100 100" className="w-emblem" aria-hidden="true">{shapes[kind] ?? shapes.grinder}</svg>;
}
