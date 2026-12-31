/**
 * The FFBFFL motor pool: one original cartoon racer per owner.
 *
 * Every vehicle is drawn as an SVG <g> in local coordinates: it fits inside
 * x ∈ [-60, 60], y ∈ [-62, 0], touches the ground at y = 0 and faces right
 * (+x is the direction of travel). The parent positions it with a transform.
 *
 * Hooks for the page's CSS: `.pr-wheel` (rotates around its own centre),
 * `.pr-exhaust` (smoke puffs at the tailpipe), `.pr-body` (the chassis, for a
 * gentle bob) and `.pr-wrecked` on the root of a crashed car.
 *
 * Flat fills and ink linework only: no ids, gradients, patterns or filters,
 * so any number of copies can share a page cheaply.
 */
import type { ReactElement, ReactNode } from "react";

export interface VehicleSpec {
  ownerId: string;
  nickname: string;
  number: number;
  body: string;
  accent: string;
  blurb: string;
}

const K = "#1a1a1a";
const PAPER = "#efe6d2";
const RED = "#8b1a1a";
const SW = 2.5;
const NUMBER_FONT = { fontFamily: "var(--pr-display, Impact, sans-serif)" } as const;

/** Shared ink style for outlined shapes. */
const ink = { stroke: K, strokeWidth: SW, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
const thin = { stroke: K, strokeWidth: 1.5, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };

export const VEHICLES: Record<string, VehicleSpec> = {
  "abhik-patel": {
    ownerId: "abhik-patel",
    nickname: "The Crash Test Rocket",
    number: 88,
    body: "#f0b423",
    accent: "#8b1a1a",
    blurb: "A fire-breathing wedge in peacock teal and marigold, with an oversized engine, a crumpled nose and Ganesh up top to clear the road.",
  },
  "tyler-kuiken": {
    ownerId: "tyler-kuiken",
    nickname: "The Lucky Minivan",
    number: 3,
    body: "#e793ad",
    accent: "#5fb0c6",
    blurb: "A drag-racing minivan on wheelie slicks, fuelled by a roof-mounted juice box and steered by a pacifier hood ornament.",
  },
  "russell-cameron": {
    ownerId: "russell-cameron",
    nickname: "The Scramble Jet",
    number: 5,
    body: "#2f6fb5",
    accent: "#e9e9e4",
    blurb: "A jet-powered go-kart with a skyscraper tail fin and a pair of sneakers underneath for when the pocket collapses.",
  },
  "dylan-williams": {
    ownerId: "dylan-williams",
    nickname: "The Value Meal Express",
    number: 44,
    body: "#cf9450",
    accent: "#b5342b",
    blurb: "A double-decker burger on onion-ring tyres, exhaling through a carton of fries and lobbying for the return of a menu deal.",
  },
  "jack-johnson": {
    ownerId: "jack-johnson",
    nickname: "La Lona Loca",
    number: 13,
    body: "#b0357a",
    accent: "#e8b931",
    blurb: "A full-size lucha libre ring on wheels, ropes and turnbuckles included, with a masked hood ornament that has never lost a staredown.",
  },
  "jakob-frank": {
    ownerId: "jakob-frank",
    nickname: "The Night Flyer",
    number: 66,
    body: "#6e6253",
    accent: "#c41e1e",
    blurb: "A cryptid coupe with moth wings, feathered antennae and red headlights that nobody has ever photographed in focus.",
  },
  "preston-hill": {
    ownerId: "preston-hill",
    nickname: "The Flat-Top Flyer",
    number: 86,
    body: "#b9bec2",
    accent: "#d9481c",
    blurb: "A rolling commercial kitchen with a chef-hat chimney, hanging ladles and a grease fire where the exhaust should be.",
  },
  "mikey-fidler": {
    ownerId: "mikey-fidler",
    nickname: "The S.S. Autopilot",
    number: 7,
    body: "#24406b",
    accent: "#f4f1ea",
    blurb: "A cruise liner bolted onto four tiny wheels, unsinkable on land and unsteerable everywhere else.",
  },
  "dylan-turner": {
    ownerId: "dylan-turner",
    nickname: "The Velvet Hustle",
    number: 12,
    body: "#6b3fa0",
    accent: "#d4a52a",
    blurb: "A suspiciously modified lowrider with a leopard-print roof, gold rims, fuzzy dice and paperwork that does not bear scrutiny.",
  },
  "dominick-cifelli": {
    ownerId: "dominick-cifelli",
    nickname: "The Holy Roller",
    number: 40,
    body: "#f7f0de",
    accent: "#8b1a1a",
    blurb: "The commissioner's kirk on wheels: steeple, bell, stained glass, pews and an organ-pipe exhaust for hymns at full throttle.",
  },
  "justin-ripple": {
    ownerId: "justin-ripple",
    nickname: "The Midnight Compactor",
    number: 31,
    body: "#3e6b3a",
    accent: "#8a8f94",
    blurb: "A dumpster with a compactor cab and a crew of masked raccoons who regard the rest of the field as leftovers.",
  },
  "dom-campese": {
    ownerId: "dom-campese",
    nickname: "The Brick Layer",
    number: 9,
    body: "#a5452f",
    accent: "#e07b2a",
    blurb: "A jalopy built entirely from bricks, with a basketball hoop on the roof, a ball that is never shot and an engine that refuses to fire.",
  },
};

/**
 * `ornament` adds a car's roof ornament, where it has one. Set it only where
 * the car is drawn large, upright and unhurt: 1 normally, -1 when the parent
 * flips the car to face left, so the ornament itself is never mirrored.
 */
interface ArtProps { ornament?: 1 | -1 }

const FALLBACK_PALETTE: [string, string][] = [
  ["#3b766e", "#e8b931"],
  ["#9a4037", "#efe6d2"],
  ["#516c93", "#d4a52a"],
  ["#785b8c", "#e793ad"],
  ["#8a691f", "#24406b"],
  ["#37634b", "#e07b2a"],
];

function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The spec for an owner, or a deterministic generic racer for anyone new. */
export function vehicleFor(ownerId: string, fallbackName?: string): VehicleSpec {
  const known = VEHICLES[ownerId];
  if (known) return known;
  const h = hash(ownerId);
  const [body, accent] = FALLBACK_PALETTE[h % FALLBACK_PALETTE.length];
  return {
    ownerId,
    nickname: fallbackName ? `The ${fallbackName} Special` : "The Unclaimed Roadster",
    number: 14 + (h % 80),
    body,
    accent,
    blurb: "A freshly built roadster still waiting for its paint job and its personality.",
  };
}

/* -------------------------------------------------------------------------- */
/* Shared parts                                                               */
/* -------------------------------------------------------------------------- */

function Wheel({ x, r = 10, rim = PAPER, tire = K, cy, spokes = 3 }: { x: number; r?: number; rim?: string; tire?: string; cy?: number; spokes?: number }) {
  const y = cy ?? -r;
  const hub = r * 0.58;
  const lines = [];
  for (let i = 0; i < spokes; i++) {
    const a = (Math.PI * i) / spokes;
    const dx = Math.cos(a) * hub * 0.92;
    const dy = Math.sin(a) * hub * 0.92;
    lines.push(<line key={i} x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} {...thin} />);
  }
  return (
    <g className="pr-wheel" style={{ transformBox: "fill-box", transformOrigin: "center" }}>
      <circle cx={x} cy={y} r={r} fill={tire} {...ink} />
      <circle cx={x} cy={y} r={hub} fill={rim} {...thin} />
      {lines}
      <circle cx={x} cy={y} r={Math.max(1.4, r * 0.14)} fill={K} />
    </g>
  );
}

function Exhaust({ x = -56, y = -16 }: { x?: number; y?: number }) {
  const puff = { fill: "#e9e3d6", stroke: K, strokeWidth: 1.5 };
  return (
    <g className="pr-exhaust" opacity={0.7}>
      <circle cx={x - 1} cy={y - 1} r={2.6} {...puff} />
      <circle cx={x - 4} cy={y - 6} r={3.4} {...puff} />
      <circle cx={x - 2} cy={y - 12} r={4.2} {...puff} />
    </g>
  );
}

function Roundel({ x, y, n, r = 8, fill = PAPER }: { x: number; y: number; n: number; r?: number; fill?: string }) {
  const digits = String(n).length;
  return (
    <g>
      <circle cx={x} cy={y} r={r} fill={fill} {...ink} strokeWidth={2} />
      <text
        x={x}
        y={y + r * 0.42}
        textAnchor="middle"
        fontSize={digits > 1 ? r * 1.05 : r * 1.25}
        fontWeight={700}
        fill={K}
        style={NUMBER_FONT}
      >
        {n}
      </text>
    </g>
  );
}

/** Speed/sweat marks and other little ink accents. */
function Marks({ d }: { d: string }) {
  return <path d={d} fill="none" {...thin} />;
}

/* -------------------------------------------------------------------------- */
/* The twelve                                                                 */
/* -------------------------------------------------------------------------- */

const PAINT = { teal: "#128a86", pink: "#e0457b", green: "#2f8f46", orange: "#ee7b1d", marigold: "#ffc93c" };

/** A string of marigolds along the given points, orange and yellow by turns. */
function Garland({ at, r = 2 }: { at: [number, number][]; r?: number }) {
  return (
    <g stroke={K} strokeWidth={r * 0.3}>
      {at.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={r} fill={i % 2 ? PAINT.marigold : PAINT.orange} />)}
    </g>
  );
}

function Flower({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g stroke={K} strokeWidth={0.7}>
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <circle key={i} cx={x + r * 0.62 * Math.cos((i * Math.PI) / 3)} cy={y + r * 0.62 * Math.sin((i * Math.PI) / 3)} r={r * 0.42} fill={PAINT.pink} />
      ))}
      <circle cx={x} cy={y} r={r * 0.36} fill={PAINT.marigold} />
    </g>
  );
}

/**
 * Ganesh, the remover of obstacles, seated in a small marigold-trimmed shrine,
 * the way he rides on dashboards across India. Drawn in its own large
 * coordinates (base at 0,0, about 134 tall) and scaled down.
 */
function GaneshShrine() {
  const skin = "#f2a07b";
  const gold = "#f2b92c";
  const line = { stroke: K, strokeWidth: 3, strokeLinejoin: "round" as const, strokeLinecap: "round" as const };
  const limb = (d: string) => (
    <>
      <path d={d} fill="none" stroke={K} strokeWidth={14} strokeLinecap="round" strokeLinejoin="round" />
      <path d={d} fill="none" stroke={skin} strokeWidth={8.5} strokeLinecap="round" strokeLinejoin="round" />
    </>
  );
  return (
    <g className="pr-shrine">
      {/* the arch and its plinth */}
      <path d="M-52 -6 L-52 -80 Q-52 -108 -24 -114 Q-8 -118 0 -132 Q8 -118 24 -114 Q52 -108 52 -80 L52 -6 Z" fill={gold} {...line} strokeWidth={5} />
      <path d="M-42 -8 L-42 -78 Q-42 -99 -20 -104 Q-6 -107 0 -115 Q6 -107 20 -104 Q42 -99 42 -78 L42 -8 Z" fill="#1d5f8f" {...line} />
      <rect x={-60} y={-9} width={120} height={11} rx={3} fill={PAINT.pink} {...line} strokeWidth={4} />
      {/* halo */}
      <circle cx={0} cy={-72} r={28} fill={PAINT.marigold} opacity={0.9} />
      {/* upper arms, holding lotus buds */}
      {limb("M-14 -50 L-30 -48 L-32 -62")}
      {limb("M14 -50 L30 -48 L32 -62")}
      {[-32, 32].map((x) => <path key={x} d={`M${x} -62 Q${x - 8} -70 ${x} -79 Q${x + 8} -70 ${x} -62 Z`} fill="#f58cb0" {...line} strokeWidth={2.4} />)}
      {/* seated on a lotus */}
      <path d="M-36 -9 Q-42 -19 -30 -19 Q-24 -24 -15 -19 Q-8 -25 0 -19 Q8 -25 15 -19 Q24 -24 30 -19 Q42 -19 36 -9 Z" fill="#f58cb0" {...line} />
      {/* body, dhoti and crossed legs */}
      <ellipse cx={0} cy={-42} rx={20} ry={19} fill={skin} {...line} />
      <path d="M-34 -22 Q-36 -33 -20 -33 Q0 -27 20 -33 Q36 -33 34 -22 Q18 -14 0 -20 Q-18 -14 -34 -22 Z" fill={PAINT.orange} {...line} />
      {/* lower hands: one raised in blessing, one resting */}
      {limb("M-17 -46 L-23 -36 L-19 -40")}
      {limb("M17 -46 L23 -34")}
      <path d="M-15 -53 Q0 -40 15 -53" fill="none" stroke={gold} strokeWidth={4} />
      {/* head: ears, crown, face */}
      <path d="M-10 -84 Q-31 -92 -31 -73 Q-29 -59 -11 -63 Z M10 -84 Q31 -92 31 -73 Q29 -59 11 -63 Z" fill={skin} {...line} />
      <path d="M-13 -83 L-11 -94 Q-5 -98 0 -108 Q5 -98 11 -94 L13 -83 Z" fill={gold} {...line} />
      <circle cx={0} cy={-91} r={3} fill={PAINT.pink} />
      <path d="M-14 -76 Q-14 -86 0 -86 Q14 -86 14 -76 Q14 -64 7 -60 L-7 -60 Q-14 -64 -14 -76 Z" fill={skin} {...line} />
      {/* trunk, curling to his left */}
      <path d="M0 -69 L0 -53 Q1 -44 9 -46 Q14 -48 11 -52" fill="none" stroke={K} strokeWidth={12} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M0 -71 L0 -53 Q1 -44 9 -46 Q14 -48 11 -52" fill="none" stroke={skin} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />
      <path d="M7 -63 L13 -58" stroke={K} strokeWidth={6.5} strokeLinecap="round" />
      <path d="M7 -63 L13 -58" stroke={PAPER} strokeWidth={3.5} strokeLinecap="round" />
      {/* calm eyes and tilak */}
      <path d="M-10 -74 Q-7 -71 -4 -74 M4 -74 Q7 -71 10 -74" fill="none" stroke={K} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M0 -83 L0 -77" stroke="#c0282d" strokeWidth={3.2} strokeLinecap="round" />
      {/* marigolds around the arch */}
      <Garland r={5.4} at={[[-52, -24], [-52, -38], [-52, -52], [-52, -66], [-51, -80], [-47, -94], [-37, -105], [-24, -112], [-11, -119], [0, -130], [11, -119], [24, -112], [37, -105], [47, -94], [51, -80], [52, -66], [52, -52], [52, -38], [52, -24]]} />
    </g>
  );
}

/** Peacock-teal and marigold paint. `ornament` swaps the smoking pipes for the shrine. */
function CrashTestRocket({ ornament }: ArtProps) {
  const s = VEHICLES["abhik-patel"];
  return (
    <>
      <Exhaust x={-57} y={-18} />
      <g className="pr-body">
        {/* rear wing */}
        <path d="M-50 -26 L-52 -42 M-42 -28 L-44 -42" fill="none" {...ink} />
        <path d="M-60 -46 L-36 -44 L-38 -39 L-60 -41 Z" fill={PAINT.teal} {...ink} />
        {/* tailpipe */}
        <rect x={-58} y={-22} width={8} height={5} rx={1.5} fill="#8a8a8a" {...thin} />
        {/* wedge body with a sweeping two-tone line */}
        <path d="M-54 -10 L-54 -24 Q-52 -30 -44 -31 L-8 -31 L14 -24 L48 -19 Q55 -17 54 -11 L50 -8 L-50 -8 Z" fill={s.body} {...ink} />
        <path d="M-53 -9 L-53 -17 Q-20 -24 4 -16 Q26 -9 50 -14 L49 -9 Z" fill={PAINT.teal} {...thin} />
        <path d="M-53 -17 Q-20 -24 4 -16 Q26 -9 51 -14" fill="none" stroke={PAPER} strokeWidth={1.6} strokeDasharray="0.1 3.6" strokeLinecap="round" />
        <Flower x={7} y={-14.5} r={5.2} />
        {/* crumpled nose */}
        <path d="M46 -19 L52 -16 L47 -13.5 L54 -11 L49 -8 L44 -10 Z" fill="#9b9b9b" {...thin} />
        {/* the oversized engine: a low cowl under the shrine, or tall with pipes */}
        {ornament ? (
          <path d="M-41 -31 L-41 -38 Q-41 -41 -37 -41 L-9 -41 Q-5 -41 -5 -38 L-5 -31 Z" fill="#c9c9c4" {...ink} />
        ) : (
          <>
            <path d="M-36 -52 L-36 -56 M-28 -52 L-28 -57 M-20 -52 L-20 -57 M-12 -52 L-12 -56" fill="none" {...ink} />
            <path d="M-40 -31 L-40 -44 Q-40 -52 -30 -52 L-14 -52 Q-6 -52 -6 -44 L-6 -31 Z" fill="#c9c9c4" {...ink} />
            <path d="M-34 -46 L-12 -46 M-34 -40.5 L-12 -40.5" fill="none" {...thin} />
          </>
        )}
        <Garland at={[[-39, -34], [-34, -32], [-28.5, -31], [-23, -30.6], [-17.5, -31], [-12, -32], [-7, -34]]} />
        {ornament ? <g transform={`translate(-23 -41) scale(${0.245 * ornament} 0.245)`}><GaneshShrine /></g> : null}
        {/* driver */}
        <circle cx={4} cy={-35} r={7} fill={PAINT.orange} {...ink} />
        <rect x={4} y={-38} width={7} height={3.5} rx={1.5} fill={PAPER} {...thin} />
        <Roundel x={-14} y={-18} n={s.number} />
      </g>
      <Wheel x={-36} r={13} rim={PAINT.marigold} />
      <Wheel x={36} r={10} rim={PAINT.marigold} />
    </>
  );
}

function LuckyMinivan() {
  const s = VEHICLES["tyler-kuiken"];
  return (
    <>
      <Exhaust x={-57} y={-14} />
      <g className="pr-body">
        <rect x={-60} y={-16} width={8} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        {/* van shell */}
        <path d="M-54 -10 L-54 -46 Q-54 -50 -49 -50 L16 -50 Q22 -50 27 -44 L42 -30 Q52 -28 53 -22 L53 -12 L-50 -10 Z" fill={s.body} {...ink} />
        {/* windows */}
        <rect x={-48} y={-45} width={28} height={13} rx={2} fill="#cfe7ee" {...thin} />
        <rect x={-15} y={-45} width={26} height={13} rx={2} fill="#cfe7ee" {...thin} />
        <path d="M16 -45 L24 -45 L37 -31 L16 -31 Z" fill="#cfe7ee" {...thin} />
        {/* sliding door */}
        <path d="M-17 -45 L-17 -14 M-14 -30 L-10 -30" fill="none" {...thin} />
        {/* racing stripe */}
        <path d="M-54 -27 L53 -24" stroke={s.accent} strokeWidth={4} />
        {/* ALLSTAR ON BOARD diamond */}
        <path d="M-34 -45 L-26 -38.5 L-34 -32 L-42 -38.5 Z" fill="#f6d34a" {...thin} />
        <text x={-34} y={-39} textAnchor="middle" fontSize={2.1} fontWeight={700} fill={K} style={NUMBER_FONT}>ALLSTAR</text>
        <text x={-34} y={-36} textAnchor="middle" fontSize={1.8} fontWeight={700} fill={K} style={NUMBER_FONT}>ON BOARD</text>
        {/* juice box + straw */}
        <rect x={-30} y={-58} width={12} height={8} fill="#f2a23a" {...thin} />
        <path d="M-27 -54 L-21 -54" stroke={K} strokeWidth={1} />
        <path d="M-21 -58 L-19 -62 L-14 -62" fill="none" stroke="#d64f75" strokeWidth={2} strokeLinecap="round" />
        {/* pacifier hood ornament */}
        <circle cx={50} cy={-35} r={3.4} fill="none" stroke={s.accent} strokeWidth={2.2} />
        <path d="M46 -31 Q50 -28 54 -31 L50 -29 Z" fill={s.accent} {...thin} />
        <path d="M50 -31 L49 -29" stroke={K} strokeWidth={1.2} />
        {/* gold stars decal */}
        <path d="M30 -18 l1.2 2.6 2.8 .3 -2.1 1.9 .6 2.8 -2.5 -1.4 -2.5 1.4 .6 -2.8 -2.1 -1.9 2.8 -.3 z" fill="#f6d34a" {...thin} />
        <path d="M-44 -20 l1 2.2 2.4 .3 -1.8 1.6 .5 2.4 -2.1 -1.2 -2.1 1.2 .5 -2.4 -1.8 -1.6 2.4 -.3 z" fill="#f6d34a" {...thin} />
        {/* wheelie bar */}
        <path d="M-52 -10 L-60 -4" fill="none" {...ink} />
        <circle cx={-59} cy={-3} r={2.6} fill={PAPER} {...thin} />
        <Roundel x={2} y={-21} n={s.number} />
      </g>
      <Wheel x={-34} r={14} rim={s.accent} />
      <Wheel x={40} r={8} rim={s.accent} />
    </>
  );
}

function ScrambleJet() {
  const s = VEHICLES["russell-cameron"];
  return (
    <>
      <Exhaust x={-58} y={-24} />
      <g className="pr-body">
        {/* jet flame */}
        <path d="M-52 -26 L-60 -22 L-54 -21 L-60 -16 L-52 -18 Z" fill="#f2a23a" {...thin} />
        {/* giant tail fin */}
        <path d="M-50 -16 L-44 -61 L-30 -61 L-26 -24 Z" fill={s.body} {...ink} />
        <path d="M-44 -61 L-30 -61" stroke={s.accent} strokeWidth={3} />
        <Roundel x={-38} y={-41} n={s.number} r={9.5} />
        {/* jet engine */}
        <rect x={-50} y={-29} width={28} height={12} rx={6} fill="#c9c9c4" {...ink} />
        <path d="M-44 -29 L-44 -17 M-38 -29 L-38 -17" stroke={K} strokeWidth={1.2} />
        {/* kart frame */}
        <path d="M-50 -13 L42 -13 Q56 -14 58 -10 L50 -8 L-50 -8 Z" fill={s.body} {...ink} />
        <path d="M-46 -11 L46 -11" stroke={s.accent} strokeWidth={2} />
        {/* nose cone */}
        <path d="M30 -13 L36 -22 L56 -14" fill={s.accent} {...ink} />
        {/* seat + driver */}
        <path d="M-20 -13 L-20 -30 Q-20 -33 -16 -33 L-12 -33 L-10 -13 Z" fill={s.accent} {...ink} />
        <path d="M-8 -13 L-6 -24 Q-4 -28 2 -27 L8 -20" fill={s.body} {...ink} />
        <circle cx={0} cy={-35} r={8} fill={s.accent} {...ink} />
        <path d="M0 -37 L8 -37 Q9 -32 4 -32 L0 -32 Z" fill={s.body} {...thin} />
        {/* steering */}
        <path d="M8 -20 L16 -26" fill="none" {...ink} />
        <ellipse cx={17} cy={-27} rx={2} ry={4} fill="none" {...ink} />
        {/* scrambling sneakers */}
        <path d="M2 -8 L-2 -3 M12 -8 L18 -4" fill="none" {...ink} />
        <path d="M-7 -3 L1 -3 Q3 -1 1 0 L-7 0 Z" fill={PAPER} {...thin} />
        <path d="M14 -4 L22 -5 Q24 -3 22 -1 L14 -1 Z" fill={PAPER} {...thin} />
        <Marks d="M24 -6 L28 -6 M23 -3 L29 -2" />
      </g>
      <Wheel x={-34} r={9} />
      <Wheel x={36} r={9} />
    </>
  );
}

function ValueMealExpress() {
  const s = VEHICLES["dylan-williams"];
  return (
    <>
      <Exhaust x={-50} y={-50} />
      <g className="pr-body">
        {/* fry carton exhaust stack */}
        <path d="M-48 -42 L-52 -50 M-45 -42 L-46 -52 M-42 -42 L-40 -51 M-39 -42 L-35 -49" stroke="#f3cf4f" strokeWidth={3.5} strokeLinecap="round" />
        <path d="M-48 -42 L-52 -50 M-45 -42 L-46 -52 M-42 -42 L-40 -51 M-39 -42 L-35 -49" stroke={K} strokeWidth={0.6} />
        <path d="M-54 -42 L-34 -42 L-37 -26 L-51 -26 Z" fill={s.accent} {...ink} />
        <path d="M-50 -37 Q-44 -33 -38 -37" fill="none" stroke={PAPER} strokeWidth={1.6} />
        {/* bottom bun */}
        <path d="M-44 -10 Q-46 -22 -36 -22 L42 -22 Q52 -22 50 -12 Q48 -8 40 -8 L-38 -8 Q-44 -8 -44 -10 Z" fill={s.body} {...ink} />
        {/* patty */}
        <path d="M-40 -22 L46 -22 Q50 -26 46 -29 L-40 -29 Q-45 -26 -40 -22 Z" fill="#5a3320" {...ink} />
        {/* cheese drips */}
        <path d="M-38 -29 L44 -29 L40 -25 L34 -29 L26 -23 L20 -29 L4 -24 L-4 -29 L-18 -24 L-24 -29 Z" fill="#f3c33a" {...thin} />
        {/* lettuce */}
        <path d="M-42 -29 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 q4 -4 8 0 L46 -31 L-42 -31 Z" fill="#6aa84f" {...thin} />
        {/* top bun dome */}
        <path d="M-40 -31 Q-40 -54 4 -54 Q48 -54 48 -31 Z" fill={s.body} {...ink} />
        {[[-22, -44], [-8, -48], [8, -49], [22, -46], [34, -40], [-30, -38], [0, -41], [16, -39]].map(([x, y], i) => (
          <ellipse key={i} cx={x} cy={y} rx={2.2} ry={1.2} fill={PAPER} stroke={K} strokeWidth={0.8} transform={`rotate(${(i * 37) % 60 - 30} ${x} ${y})`} />
        ))}
        {/* driver window in the bun */}
        <path d="M24 -32 Q26 -40 36 -38 Q42 -36 42 -32 Z" fill="#cfe7ee" {...thin} />
        {/* 4 FOR 4 sign */}
        <path d="M46 -48 L46 -38" fill="none" {...ink} />
        <rect x={36} y={-61} width={22} height={13} rx={2} fill={PAPER} {...ink} strokeWidth={2} />
        <text x={47} y={-51.5} textAnchor="middle" fontSize={5.4} fontWeight={700} fill={s.accent} style={NUMBER_FONT}>4 FOR 4</text>
        <Roundel x={4} y={-15} n={s.number} r={6.5} />
      </g>
      {/* onion-ring tyres */}
      <Wheel x={-30} r={10} tire="#c88a35" rim={PAPER} />
      <Wheel x={34} r={10} tire="#c88a35" rim={PAPER} />
    </>
  );
}

function LonaLoca() {
  const s = VEHICLES["jack-johnson"];
  return (
    <>
      <Exhaust x={-57} y={-18} />
      <g className="pr-body">
        <rect x={-60} y={-20} width={8} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        {/* rear corner post */}
        <rect x={-50} y={-54} width={5} height={30} fill="#c9c9c4" {...ink} />
        <rect x={-51} y={-50} width={7} height={5} fill="#2f6fb5" {...thin} />
        <rect x={-51} y={-43} width={7} height={5} fill="#2f6fb5" {...thin} />
        {/* tiny masked wrestler, flexing */}
        <path d="M-10 -26 L-10 -40 Q-6 -44 -2 -40 L-2 -26" fill={s.accent} {...ink} />
        <path d="M-10 -38 L-16 -44 L-14 -48 M-2 -38 L4 -44 L2 -48" fill="none" {...ink} />
        <circle cx={-6} cy={-48} r={5.5} fill={s.body} {...ink} />
        <path d="M-9 -49 L-7 -47 M-3 -49 L-5 -47" stroke={PAPER} strokeWidth={1.6} strokeLinecap="round" />
        <path d="M-6 -54 L-6 -43" stroke={s.accent} strokeWidth={1.4} />
        {/* front corner post */}
        <rect x={38} y={-54} width={5} height={30} fill="#c9c9c4" {...ink} />
        <rect x={37} y={-50} width={7} height={5} fill={RED} {...thin} />
        <rect x={37} y={-43} width={7} height={5} fill={RED} {...thin} />
        {/* ropes */}
        <path d="M-45 -48 L38 -48 M-45 -41 L38 -41 M-45 -34 L38 -34" fill="none" stroke={K} strokeWidth={2} />
        <path d="M-45 -48 L38 -48 M-45 -41 L38 -41 M-45 -34 L38 -34" fill="none" stroke={PAPER} strokeWidth={0.8} />
        {/* apron */}
        <path d="M-54 -26 L50 -26 L50 -10 L-54 -10 Z" fill={s.body} {...ink} />
        <path d="M-54 -23 L50 -23" stroke={s.accent} strokeWidth={2.5} />
        {[-44, -32, -20, 20, 32].map((x) => (
          <path key={x} d={`M${x} -20 l4 6 l4 -6`} fill="none" stroke={s.accent} strokeWidth={1.6} strokeLinejoin="round" />
        ))}
        {/* masked hood ornament */}
        <path d="M48 -26 L52 -30" fill="none" {...ink} />
        <path d="M50 -30 Q50 -42 56 -42 Q62 -42 60 -30 Q56 -27 50 -30 Z" fill={s.accent} {...ink} />
        <path d="M52 -37 Q54 -34 56 -37 M57 -37 Q58.5 -34 60 -36" fill="none" stroke={s.body} strokeWidth={1.6} />
        <path d="M55 -42 L55 -31" stroke={s.body} strokeWidth={1.4} />
        <Roundel x={0} y={-17} n={s.number} r={7} />
      </g>
      <Wheel x={-36} r={9} rim={s.accent} />
      <Wheel x={36} r={9} rim={s.accent} />
    </>
  );
}

function NightFlyer() {
  const s = VEHICLES["jakob-frank"];
  return (
    <>
      <Exhaust x={-57} y={-16} />
      <g className="pr-body">
        {/* back wing */}
        <path d="M-4 -30 Q-22 -60 -44 -62 Q-56 -60 -58 -52 Q-48 -48 -50 -42 Q-36 -40 -22 -30 Z" fill="#8e826f" {...ink} />
        <rect x={-60} y={-18} width={8} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        {/* coupe body */}
        <path d="M-54 -10 L-54 -20 Q-52 -28 -36 -30 Q-20 -40 6 -40 Q24 -40 32 -28 L50 -24 Q57 -22 56 -12 L52 -8 L-50 -8 Z" fill={s.body} {...ink} />
        <path d="M-12 -38 Q2 -37 12 -37 Q22 -36 26 -29 L-16 -29 Z" fill="#2d2a26" {...thin} />
        {/* front wing */}
        <path d="M2 -32 Q-12 -58 -34 -60 Q-44 -58 -46 -50 Q-36 -46 -40 -40 Q-24 -40 -14 -30 Z" fill="#a89a82" {...ink} />
        <path d="M-46 -50 q2 3 5 2 q1 3 4 3 q1 3 4 2" fill="none" stroke={K} strokeWidth={1.2} />
        <circle cx={-26} cy={-48} r={5} fill={PAPER} {...thin} />
        <circle cx={-38} cy={-55} r={2.2} fill="#5a4f42" />
        <circle cx={-26} cy={-48} r={2.4} fill={s.accent} />
        <path d="M-12 -34 Q-20 -46 -34 -54 M-16 -32 Q-30 -40 -42 -44" fill="none" stroke={K} strokeWidth={1} />
        {/* antennae */}
        <path d="M18 -39 Q24 -52 34 -58 M22 -38 Q30 -48 42 -52" fill="none" {...ink} />
        <path d="M24 -50 l-3 -2 M27 -54 l-3 -3 M30 -56 l-2 -3 M28 -46 l-2 -3 M33 -50 l-2 -3 M37 -51 l-1 -3" stroke={K} strokeWidth={1.2} />
        {/* glowing red eyes / headlights */}
        <path d="M58 -22 L64 -25 M58 -18 L65 -18 M58 -14 L64 -11" stroke={s.accent} strokeWidth={1.6} strokeLinecap="round" />
        <circle cx={51} cy={-19} r={4} fill={s.accent} {...ink} strokeWidth={2} />
        <circle cx={52} cy={-20} r={1.3} fill="#ffd6d6" />
        <Roundel x={2} y={-20} n={s.number} r={7.5} />
      </g>
      <Wheel x={-34} r={10} />
      <Wheel x={34} r={10} />
    </>
  );
}

function FlatTopFlyer() {
  const s = VEHICLES["preston-hill"];
  return (
    <>
      <Exhaust x={-56} y={-26} />
      <g className="pr-body">
        {/* grease-fire exhaust */}
        <path d="M-50 -22 Q-60 -24 -58 -16 Q-62 -14 -56 -10 Q-52 -12 -50 -12 Z" fill="#f2a23a" {...thin} />
        <path d="M-50 -20 Q-56 -19 -54 -15 Q-55 -13 -51 -12 Z" fill="#f6d34a" />
        {/* chef-hat chimney */}
        <rect x={-34} y={-54} width={7} height={8} fill="#9b9b9b" {...ink} />
        <path d="M-38 -54 Q-42 -62 -35 -61 Q-31 -66 -26 -61 Q-19 -62 -23 -54 Z" fill="#ffffff" {...ink} />
        {/* kitchen box */}
        <path d="M-50 -10 L-50 -46 Q-50 -48 -48 -48 L34 -48 L34 -10 Z" fill={s.body} {...ink} />
        <path d="M-50 -44 L34 -44" fill="none" {...thin} />
        {/* serving window */}
        <rect x={-38} y={-40} width={52} height={14} fill="#3a3a3a" {...thin} />
        {/* flat-top grill with patties */}
        <rect x={-36} y={-29} width={48} height={3} fill="#7d7d7d" {...thin} />
        <ellipse cx={-24} cy={-30} rx={4} ry={1.5} fill="#5a3320" />
        <ellipse cx={-10} cy={-30} rx={4} ry={1.5} fill="#5a3320" />
        <path d="M-24 -33 q1 -3 0 -5 M-10 -33 q1 -3 0 -5" fill="none" stroke={PAPER} strokeWidth={1} />
        {/* awning */}
        <path d="M-42 -40 L18 -40 L22 -34 L-46 -34 Z" fill={PAPER} {...ink} />
        {[-38, -26, -14, -2, 10].map((x) => (
          <path key={x} d={`M${x} -40 L${x + 6} -40 L${x + 7} -34 L${x - 1} -34 Z`} fill={s.accent} />
        ))}
        <path d="M-42 -40 L18 -40 L22 -34 L-46 -34 Z" fill="none" {...thin} />
        {/* hanging ladles */}
        <path d="M-36 -34 L-36 -28 M-28 -34 L-28 -27" fill="none" stroke={K} strokeWidth={1.2} />
        <ellipse cx={-36} cy={-27} rx={2.2} ry={1.6} fill="#9b9b9b" {...thin} />
        <ellipse cx={-28} cy={-26} rx={2.2} ry={1.6} fill="#9b9b9b" {...thin} />
        {/* cab */}
        <path d="M34 -10 L34 -36 L44 -36 Q50 -36 54 -24 L56 -12 L52 -10 Z" fill={s.accent} {...ink} />
        <path d="M38 -33 L44 -33 Q48 -33 51 -24 L38 -24 Z" fill="#cfe7ee" {...thin} />
        {/* YES CHEF lettering */}
        <text x={6} y={-14} textAnchor="middle" fontSize={5.6} fontWeight={700} fill={RED} style={NUMBER_FONT}>YES CHEF!!</text>
        <Roundel x={44} y={-17} n={s.number} r={6} />
      </g>
      <Wheel x={-30} r={10} />
      <Wheel x={38} r={10} />
    </>
  );
}

function Autopilot() {
  const s = VEHICLES["mikey-fidler"];
  return (
    <>
      <Exhaust x={-58} y={-24} />
      <g className="pr-body">
        {/* funnel smoke */}
        <circle cx={-10} cy={-60} r={2.4} fill="#d8d2c4" {...thin} />
        {/* funnel */}
        <path d="M-14 -46 L-12 -58 L0 -58 L0 -46 Z" fill="#c0392b" {...ink} />
        <path d="M-12.5 -55 L0 -55" stroke={K} strokeWidth={3} />
        {/* upper decks */}
        <rect x={-32} y={-46} width={44} height={8} fill={s.accent} {...ink} />
        <rect x={-44} y={-38} width={70} height={9} fill={s.accent} {...ink} />
        {[-26, -18, -10, -2, 6].map((x) => (
          <rect key={x} x={x} y={-44} width={4} height={3} fill="#cfe7ee" stroke={K} strokeWidth={0.8} />
        ))}
        {[-38, -30, -22, -14, -6, 2, 10, 18].map((x) => (
          <rect key={x} x={x} y={-36} width={4} height={3.5} fill="#cfe7ee" stroke={K} strokeWidth={0.8} />
        ))}
        {/* lifeboat */}
        <path d="M-46 -42 L-46 -38 M-34 -42 L-34 -38" stroke={K} strokeWidth={1} />
        <path d="M-50 -44 Q-40 -38 -30 -44 Z" fill="#f2a23a" {...thin} />
        {/* hull */}
        <path d="M-56 -30 L44 -30 Q54 -32 60 -42 L52 -14 Q50 -12 46 -12 L-50 -12 Q-54 -14 -56 -20 Z" fill={s.body} {...ink} />
        <path d="M-55 -17 L51 -17" stroke="#c0392b" strokeWidth={3} />
        {[-44, -32, -20, -8, 4, 16].map((x) => (
          <circle key={x} cx={x} cy={-24} r={2.4} fill="#cfe7ee" stroke={K} strokeWidth={1} />
        ))}
        {/* anchor */}
        <path d="M44 -26 L44 -19 M41 -21 Q44 -17 47 -21" fill="none" stroke={s.accent} strokeWidth={1.5} strokeLinecap="round" />
        <rect x={-60} y={-26} width={6} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        <Roundel x={31} y={-23} n={s.number} r={6} />
      </g>
      <Wheel x={-40} r={6} spokes={2} />
      <Wheel x={-14} r={6} spokes={2} />
      <Wheel x={12} r={6} spokes={2} />
      <Wheel x={38} r={6} spokes={2} />
    </>
  );
}

function VelvetHustle() {
  const s = VEHICLES["dylan-turner"];
  return (
    <>
      <Exhaust x={-58} y={-12} />
      <g className="pr-body">
        <rect x={-60} y={-14} width={7} height={3.5} rx={1.5} fill={s.accent} {...thin} />
        {/* long low body */}
        <path d="M-58 -9 L-58 -20 Q-56 -26 -46 -26 L-30 -27 Q-22 -42 -2 -42 L14 -42 Q24 -41 30 -27 L50 -25 Q58 -23 58 -15 L56 -9 Z" fill={s.body} {...ink} />
        {/* leopard vinyl roof */}
        <path d="M-27 -28 Q-20 -40 -2 -40 L13 -40 Q22 -39 27 -28 Z" fill="#dcb66c" {...thin} />
        {[[-18, -33], [-10, -37], [-4, -31], [4, -36], [10, -32], [18, -34], [-14, -30], [20, -30]].map(([x, y], i) => (
          <path key={i} d={`M${x - 1.6} ${y} q1.6 -2.2 3.2 0 q-1.6 2.2 -3.2 0`} fill="none" stroke={K} strokeWidth={1.1} />
        ))}
        {/* windows cut into the roof */}
        <path d="M-20 -29 Q-16 -36 -6 -36 L-6 -29 Z" fill="#cfe7ee" {...thin} />
        <path d="M-2 -36 L10 -36 Q18 -35 21 -29 L-2 -29 Z" fill="#cfe7ee" {...thin} />
        {/* fuzzy dice */}
        <path d="M14 -36 L14 -32 M17 -36 L17 -31" stroke={K} strokeWidth={0.8} />
        <rect x={12} y={-32} width={4} height={4} rx={0.8} fill="#f08cb8" stroke={K} strokeWidth={0.9} />
        <rect x={15.5} y={-31} width={4} height={4} rx={0.8} fill="#f08cb8" stroke={K} strokeWidth={0.9} />
        {/* gold pinstripe flames */}
        <path d="M34 -18 Q22 -20 16 -16 Q24 -15 20 -12 Q30 -14 38 -12" fill="none" stroke={s.accent} strokeWidth={1.6} />
        <path d="M-58 -20 L50 -19" stroke={s.accent} strokeWidth={1.4} />
        {/* NOT STREET LEGAL plate */}
        <rect x={-57} y={-25} width={16} height={9} rx={1} fill={PAPER} {...thin} />
        <text x={-49} y={-21.4} textAnchor="middle" fontSize={2.5} fontWeight={700} fill={RED} style={NUMBER_FONT}>NOT STREET</text>
        <text x={-49} y={-17.6} textAnchor="middle" fontSize={2.7} fontWeight={700} fill={RED} style={NUMBER_FONT}>LEGAL</text>
        <Roundel x={0} y={-18} n={s.number} r={7} />
      </g>
      {/* gold rims, slammed */}
      <Wheel x={-36} r={9} rim={s.accent} spokes={4} />
      <Wheel x={38} r={9} rim={s.accent} spokes={4} />
    </>
  );
}

function HolyRoller() {
  const s = VEHICLES["dominick-cifelli"];
  return (
    <>
      <Exhaust x={-58} y={-34} />
      <g className="pr-body">
        {/* organ-pipe exhaust */}
        <rect x={-58} y={-34} width={4} height={22} fill="#c9a44a" {...thin} />
        <rect x={-54} y={-30} width={4} height={18} fill="#c9a44a" {...thin} />
        <rect x={-62} y={-28} width={4} height={16} fill="#c9a44a" {...thin} />
        {/* nave */}
        <rect x={-50} y={-38} width={80} height={28} fill={s.body} {...ink} />
        {[-32, -26, -20, -14].map((y) => (
          <path key={y} d={`M-50 ${y} L30 ${y}`} stroke="#b8ad95" strokeWidth={0.9} />
        ))}
        {/* roof */}
        <path d="M-54 -38 L-44 -50 L32 -50 L34 -38 Z" fill={s.accent} {...ink} />
        <path d="M-44 -46 L32 -46 M-48 -42 L33 -42" stroke="#5e1010" strokeWidth={1} />
        {/* open pew section */}
        <rect x={-46} y={-34} width={18} height={18} rx={1} fill="#3a2a1e" {...thin} />
        <path d="M-44 -26 L-44 -18 M-38 -26 L-38 -18 M-32 -26 L-32 -18" stroke="#b5875a" strokeWidth={2.4} />
        <path d="M-46 -20 L-28 -20" stroke="#b5875a" strokeWidth={1.5} />
        {/* stained glass */}
        <path d="M-20 -14 L-20 -26 Q-20 -34 -13 -34 Q-6 -34 -6 -26 L-6 -14 Z" fill="#5fb0c6" {...ink} strokeWidth={2} />
        <path d="M-20 -24 L-6 -24 M-13 -34 L-13 -14 M-20 -19 L-13 -24 L-6 -19" stroke={K} strokeWidth={1} />
        <path d="M-19.5 -24 L-13.5 -24 L-13.5 -32.5 Q-19 -32 -19.5 -26 Z" fill="#c0392b" />
        <path d="M-12.5 -24 L-6.5 -24 L-6.5 -19.5 L-12.5 -14.5 Z" fill="#f2c14e" />
        {/* steeple tower */}
        <rect x={30} y={-44} width={18} height={34} fill={s.body} {...ink} />
        <path d="M28 -44 L39 -60 L50 -44 Z" fill={s.accent} {...ink} />
        <path d="M39 -60 L39 -63 M37.5 -61.8 L40.5 -61.8" stroke={K} strokeWidth={1.3} />
        {/* belfry and bell */}
        <path d="M33 -30 L33 -38 Q39 -43 45 -38 L45 -30 Z" fill="#3a3a3a" {...thin} />
        <path d="M36 -31 Q36 -38 39 -38 Q42 -38 42 -31 Z" fill="#d4a52a" {...thin} />
        <circle cx={39} cy={-30.5} r={1} fill={K} />
        {/* red door */}
        <path d="M35 -10 L35 -20 Q39 -25 43 -20 L43 -10 Z" fill={s.accent} {...thin} />
        <Roundel x={11} y={-24} n={s.number} r={7} />
        {/* front bumper */}
        <path d="M48 -14 L54 -14 L54 -10 L48 -10" fill="#7d7d7d" {...thin} />
      </g>
      <Wheel x={-34} r={10} rim="#d4a52a" spokes={4} />
      <Wheel x={36} r={10} rim="#d4a52a" spokes={4} />
    </>
  );
}

function Raccoon({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-6 -4 L-5 -10 L-2 -6 M6 -4 L5 -10 L2 -6" fill="#8a8f94" {...thin} />
      <ellipse cx={0} cy={-2} rx={6.5} ry={5.5} fill="#8a8f94" {...thin} />
      <path d="M-6 -3 Q0 -6 6 -3 Q6 0 3 0 Q0 -2 -3 0 Q-6 0 -6 -3 Z" fill={K} />
      <circle cx={-2.6} cy={-2.5} r={1.1} fill="#fff" />
      <circle cx={2.6} cy={-2.5} r={1.1} fill="#fff" />
      <ellipse cx={0} cy={1.5} rx={1.4} ry={1} fill={K} />
    </g>
  );
}

function MidnightCompactor() {
  const s = VEHICLES["justin-ripple"];
  return (
    <>
      <Exhaust x={-57} y={-18} />
      <g className="pr-body">
        <rect x={-60} y={-20} width={8} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        {/* propped lid */}
        <path d="M-50 -40 L-58 -56 L-48 -60 L-42 -42" fill={s.body} {...ink} />
        {/* raccoon crew peeking over the rim */}
        <Raccoon x={-30} y={-41} />
        <Raccoon x={-12} y={-42} s={1.1} />
        <Raccoon x={6} y={-41} s={0.95} />
        {/* dumpster */}
        <path d="M-52 -40 L32 -40 L28 -10 L-48 -10 Z" fill={s.body} {...ink} />
        <path d="M-52 -40 L32 -40 L31.4 -36 L-51.4 -36 Z" fill="#2c4d2a" {...thin} />
        <path d="M-30 -36 L-30 -12 M8 -36 L8 -12" stroke="#2c4d2a" strokeWidth={1.6} />
        {/* banana peel draped over the edge */}
        <path d="M14 -40 Q16 -46 20 -44 L22 -40 L24 -33 L20 -38 L17 -32 L16 -38 Z" fill="#f3cf4f" {...thin} />
        {/* stencil */}
        <text x={-19} y={-12.5} fontSize={3.8} fontWeight={700} fill={PAPER} style={NUMBER_FONT}>NO DUMPING</text>
        {/* compactor cab */}
        <path d="M32 -10 L32 -36 L44 -36 Q52 -35 54 -24 L55 -12 L52 -10 Z" fill={s.accent} {...ink} />
        <path d="M36 -33 L44 -33 Q49 -32 51 -24 L36 -24 Z" fill="#cfe7ee" {...thin} />
        <Raccoon x={42} y={-26} s={0.8} />
        {/* flies */}
        <path d="M-40 -52 q2 -2 4 0 q-2 2 -4 0 M-2 -56 q2 -2 4 0 q-2 2 -4 0" fill="none" stroke={K} strokeWidth={0.9} />
        <path d="M-36 -52 l2 -1 M2 -56 l2 1" stroke={K} strokeWidth={0.6} strokeDasharray="1 1" />
        <Roundel x={-10} y={-24} n={s.number} r={7} />
      </g>
      <Wheel x={-32} r={10} />
      <Wheel x={42} r={10} />
    </>
  );
}

function BrickLayer() {
  const s = VEHICLES["dom-campese"];
  const rows = [-38, -32, -26, -20, -14];
  return (
    <>
      <Exhaust x={-56} y={-12} />
      <g className="pr-body" transform="rotate(3 0 -10)">
        {/* droopy tailpipe */}
        <path d="M-50 -14 Q-56 -14 -56 -9" fill="none" stroke="#7d7d7d" strokeWidth={3.5} strokeLinecap="round" />
        {/* brick body */}
        <path d="M-50 -10 L-50 -38 Q-50 -42 -46 -42 L-8 -42 L-2 -30 L44 -30 Q50 -30 50 -24 L50 -10 Z" fill={s.body} {...ink} />
        {rows.map((y, i) => (
          <g key={y}>
            <path d={`M${y < -30 ? -50 : -50} ${y + 4} L${y < -30 ? -5 : 50} ${y + 4}`} stroke="#d9c7a8" strokeWidth={1} />
            {Array.from({ length: 12 }, (_, j) => -50 + j * 9 + (i % 2) * 4.5)
              .filter((x) => x > -50 && x < (y < -30 ? -6 : 50))
              .map((x) => (
                <path key={x} d={`M${x} ${y} L${x} ${y + 4}`} stroke="#d9c7a8" strokeWidth={1} />
              ))}
          </g>
        ))}
        <path d="M-50 -10 L-50 -38 Q-50 -42 -46 -42 L-8 -42 L-2 -30 L44 -30 Q50 -30 50 -24 L50 -10 Z" fill="none" {...ink} />
        {/* window with the unshot ball */}
        <path d="M-40 -38 L-14 -38 L-10 -31 L-40 -31 Z" fill="#cfe7ee" {...thin} />
        <circle cx={-24} cy={-33} r={3.8} fill={s.accent} {...thin} />
        <path d="M-27.8 -33 L-20.2 -33 M-24 -36.8 L-24 -29.2" stroke={K} strokeWidth={0.8} />
        {/* hoop on the roof */}
        <path d="M-30 -42 L-30 -54" fill="none" {...ink} />
        <rect x={-36} y={-62} width={22} height={11} fill="#fff" {...ink} strokeWidth={2} />
        <rect x={-27} y={-59} width={8} height={5} fill="none" stroke={RED} strokeWidth={1.4} />
        <ellipse cx={-15} cy={-53} rx={6} ry={1.6} fill="none" stroke={s.accent} strokeWidth={2} />
        <path d="M-20 -53 L-18 -47 L-12 -47 L-10 -53 M-17 -53 L-16 -47 M-13 -53 L-14 -47" fill="none" stroke={K} strokeWidth={0.8} />
        {/* engine refusing to fire */}
        <path d="M44 -34 q2 -4 5 -2 q3 -4 6 0" fill="none" {...thin} />
        <text x={52} y={-40} textAnchor="middle" fontSize={7} fontWeight={700} fill={K} style={NUMBER_FONT}>?</text>
        <Roundel x={18} y={-20} n={s.number} r={7} />
      </g>
      <Wheel x={-34} r={11} />
      {/* the sad flat */}
      <Wheel x={36} r={10} cy={-8.5} />
      <path d="M26 -1 Q36 2.5 46 -1 Q36 0 26 -1 Z" fill={K} {...thin} />
    </>
  );
}

function GenericRacer({ spec }: { spec: VehicleSpec }) {
  return (
    <>
      <Exhaust x={-57} y={-16} />
      <g className="pr-body">
        <rect x={-60} y={-18} width={8} height={4} rx={1.5} fill="#7d7d7d" {...thin} />
        <path d="M-54 -10 L-54 -22 Q-52 -28 -40 -28 L-16 -28 Q-8 -38 6 -38 Q16 -38 20 -28 L48 -24 Q56 -22 55 -12 L52 -8 L-50 -8 Z" fill={spec.body} {...ink} />
        <path d="M-6 -36 Q4 -36 12 -36 Q16 -34 17 -29 L-12 -29 Z" fill="#cfe7ee" {...thin} />
        <path d="M-52 -18 L52 -16" stroke={spec.accent} strokeWidth={3.5} />
        <circle cx={4} cy={-32} r={5} fill={spec.accent} {...thin} />
        <Roundel x={14} y={-17} n={spec.number} r={7} />
      </g>
      <Wheel x={-34} r={10} rim={spec.accent} />
      <Wheel x={36} r={10} rim={spec.accent} />
    </>
  );
}

const ART: Record<string, (props: ArtProps) => ReactElement> = {
  "abhik-patel": CrashTestRocket,
  "tyler-kuiken": LuckyMinivan,
  "russell-cameron": ScrambleJet,
  "dylan-williams": ValueMealExpress,
  "jack-johnson": LonaLoca,
  "jakob-frank": NightFlyer,
  "preston-hill": FlatTopFlyer,
  "mikey-fidler": Autopilot,
  "dylan-turner": VelvetHustle,
  "dominick-cifelli": HolyRoller,
  "justin-ripple": MidnightCompactor,
  "dom-campese": BrickLayer,
};

/** Crash dressing shared by every wreck: cracks, a plume and a runaway wheel. */
function WreckOverlay({ spec }: { spec: VehicleSpec }) {
  const puff = { fill: "#bdb6a6", stroke: K, strokeWidth: 1.5 };
  return (
    <g>
      <path d="M-6 -30 L-2 -24 L-7 -20 L-1 -14 M18 -28 L14 -22 L19 -18" fill="none" stroke={K} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={-4} cy={-44} r={6} {...puff} opacity={0.85} />
      <circle cx={4} cy={-52} r={7.5} {...puff} opacity={0.8} />
      <circle cx={-2} cy={-60} r={5.5} {...puff} opacity={0.7} />
      <path d="M-14 -34 l-4 -4 M16 -38 l5 -3 M10 -46 l3 -5" stroke={RED} strokeWidth={1.8} strokeLinecap="round" />
      {/* the wheel that got away */}
      <g transform="translate(56 -7) rotate(-25)">
        <ellipse cx={0} cy={0} rx={4} ry={7} fill={K} {...thin} />
        <ellipse cx={0} cy={0} rx={2} ry={3.6} fill={spec.accent} {...thin} />
      </g>
      <path d="M48 -2 q2 -3 4 0 M60 -2 q2 -3 4 0" fill="none" {...thin} />
    </g>
  );
}

export function Vehicle({ ownerId, label, wrecked, ornament }: { ownerId: string; label?: string; wrecked?: boolean } & ArtProps): ReactElement {
  const spec = vehicleFor(ownerId, label);
  const Art = ART[ownerId];
  const art: ReactNode = Art ? <Art ornament={wrecked ? undefined : ornament} /> : <GenericRacer spec={spec} />;
  if (!wrecked) {
    return (
      <g className="pr-vehicle" data-owner={ownerId}>
        {label ? <title>{label}</title> : null}
        {art}
      </g>
    );
  }
  return (
    <g className="pr-vehicle pr-wrecked" data-owner={ownerId}>
      {label ? <title>{label}</title> : null}
      {/* nose in the dirt, body squashed */}
      <g transform="rotate(10 44 0) translate(0 1) scale(1 0.92)">{art}</g>
      <WreckOverlay spec={spec} />
    </g>
  );
}
