import type { ScenarioRow } from "../../lib/playoffScenario";
import { EditableText } from "../../components/Editorial";
import { Vehicle } from "./vehicles";
import { recordOf, remainingFor } from "./raceEngine";
import { JUNK_CAPTIONS } from "./copy";
import { pct, SIMULATIONS, type RaceModel } from "./useRaceModel";

/** Poses for wrecks: where each eliminated car ends up in the yard. */
const POSES = [
  { t: "translate(120 120) rotate(-74)", rope: true },       // hanging from the oak
  { t: "translate(330 232) rotate(24)", rope: false },       // nose-down in the ditch
  { t: "translate(566 206) rotate(-14)", rope: false },      // on the scrap pile
  { t: "translate(760 214) rotate(180) scale(1 -1)", rope: false }, // facing the wrong way
  { t: "translate(440 120) rotate(-12)", rope: false },
  { t: "translate(660 110) rotate(10)", rope: false },
];

export function Junkyard({ model, odds }: { model: RaceModel; odds: Map<string, ScenarioRow> }) {
  const snap = model.snapshots[model.snapshots.length - 1];
  const v = model.current.verdicts;
  const firstWeek = (id: string, kind: "eliminated" | "clinched") => model.snapshots.find(s => s.verdicts[id]?.playoff === kind)?.week ?? model.latestWeek;
  const eliminated = snap.table.filter(r => v[r.ownerId]?.playoff === "eliminated");
  const clinched = snap.table.filter(r => v[r.ownerId]?.playoff === "clinched");
  const longShots = snap.table.filter(r => v[r.ownerId]?.playoff === "alive" && (odds.get(r.ownerId)?.odds ?? 1) < 0.1);
  const nearlyIn = snap.table.filter(r => v[r.ownerId]?.playoff === "alive" && (odds.get(r.ownerId)?.odds ?? 0) >= 0.995);
  const name = (id: string) => model.byId.get(id)?.name ?? id;
  const P = model.rules.playoffTeams;

  const why = (id: string) => {
    const row = snap.table.find(r => r.ownerId === id)!;
    const best = row.wins + remainingFor(model.games, id, model.latestWeek).length;
    const above = snap.table.filter(r => r.ownerId !== id && r.wins > best).length;
    return above >= P
      ? `Best possible finish ${best} wins; ${above} teams already have more.`
      : model.current.method === "exact"
        ? `Best possible finish ${best} wins. Checked all ${model.current.outcomes.toLocaleString("en-US")} combinations of the remaining results: none gets them in.`
        : `Best possible finish ${best} wins: not enough.`;
  };

  return (
    <div className="pr-yard">
      <article className="pr-yard-zone zone-junk">
        <header><h3><EditableText id="race.yard.junk.title" fallback="The Junkyard" /></h3><p><EditableText id="race.yard.junk.sub" fallback="Mathematically eliminated. Proven, not projected." /></p></header>
        <svg viewBox="0 0 900 300" className="pr-yard-scene" role="img" aria-label={eliminated.length ? `Wrecked cars: ${eliminated.map(r => name(r.ownerId)).join(", ")}` : "The junkyard is empty"}>
          <rect width="900" height="300" fill="#e4d4b2" />
          <path d="M0 250 Q220 236 450 252 T900 246 V300 H0 Z" fill="#b99c74" stroke="#1a1a1a" strokeWidth="3" />
          {Array.from({ length: 24 }, (_, i) => <line key={i} x1={i * 40 + 10} y1="150" x2={i * 40 + 10} y2="252" stroke="#1a1a1a" strokeWidth="2" opacity=".35" />)}
          <line x1="0" y1="164" x2="900" y2="164" stroke="#1a1a1a" strokeWidth="2" opacity=".35" />
          {/* the Elimination Oak */}
          <path d="M60 252 C70 180 50 120 80 60 M80 60 C120 40 170 40 200 30 M80 60 C60 40 30 40 10 30 M78 100 C110 90 140 92 160 84" fill="none" stroke="#1a1a1a" strokeWidth="11" strokeLinecap="round" />
          <path d="M60 252 C70 180 50 120 80 60" fill="none" stroke="#7a5a3a" strokeWidth="6" strokeLinecap="round" />
          {/* the ditch */}
          <path d="M250 254 Q330 300 410 254" fill="#7d6347" stroke="#1a1a1a" strokeWidth="3" />
          {/* scrap pile */}
          <path d="M480 252 L520 196 L560 214 L600 186 L650 252 Z" fill="#9c8a6c" stroke="#1a1a1a" strokeWidth="3" />
          <text x="840" y="40" textAnchor="end" className="pr-sign pr-sign-small">NO REFUNDS · NO PLAYOFFS</text>
          {eliminated.slice(0, POSES.length).map((r, i) => (
            <g key={r.ownerId}>
              {POSES[i].rope ? <line x1="150" y1="34" x2="148" y2="72" stroke="#1a1a1a" strokeWidth="3" /> : null}
              <g transform={POSES[i].t}><g transform="scale(1.05)"><Vehicle ownerId={r.ownerId} wrecked /></g></g>
            </g>
          ))}
          {!eliminated.length ? <text x="450" y="130" textAnchor="middle" className="pr-sign">VACANCY. FOR NOW.</text> : null}
        </svg>
        <ul className="pr-yard-list">
          {eliminated.map((r, i) => (
            <li key={r.ownerId}><b>{name(r.ownerId)}</b> ({recordOf(r)}) · {JUNK_CAPTIONS[i % JUNK_CAPTIONS.length]} since Week {firstWeek(r.ownerId, "eliminated")}.<small>{why(r.ownerId)}</small></li>
          ))}
        </ul>
      </article>

      <article className="pr-yard-zone zone-tow">
        <header><h3><EditableText id="race.yard.tow.title" fallback="The Tow Hook" /></h3><p><EditableText id="race.yard.tow.sub" fallback="Still alive, but under 10% in the model. Not eliminated." /></p></header>
        <svg viewBox="0 0 900 220" className="pr-yard-scene" role="img" aria-label={longShots.length ? `Long shots on the tow hook: ${longShots.map(r => name(r.ownerId)).join(", ")}` : "Nobody on the tow hook"}>
          <rect width="900" height="220" fill="#e4d4b2" />
          <rect y="186" width="900" height="34" fill="#3a3330" />
          {/* generic tow truck */}
          <g transform="translate(700 186)">
            <rect x="-10" y="-70" width="150" height="50" fill="#f0b423" stroke="#1a1a1a" strokeWidth="3.5" />
            <path d="M60 -70 V-112 H118 L140 -70 Z" fill="#f0b423" stroke="#1a1a1a" strokeWidth="3.5" />
            <rect x="74" y="-104" width="38" height="28" fill="#cfe3ea" stroke="#1a1a1a" strokeWidth="3" />
            <path d="M-10 -60 L-60 -120 L-110 -40" fill="none" stroke="#1a1a1a" strokeWidth="6" />
            <circle cx="20" cy="-14" r="16" fill="#1a1a1a" /><circle cx="110" cy="-14" r="16" fill="#1a1a1a" />
            <text x="64" y="-36" textAnchor="middle" className="pr-sign pr-sign-small">TOW-B-GONE</text>
          </g>
          {longShots.slice(0, 3).map((r, i) => (
            <g key={r.ownerId}>
              <line x1={i === 0 ? 590 : 520 - (i - 1) * 190} y1="146" x2={470 - i * 190} y2="160" stroke="#1a1a1a" strokeWidth="3" strokeDasharray="6 4" />
              <g transform={`translate(${440 - i * 190} 186) rotate(${-6 + i * 3})`}><g transform="scale(1.25)"><Vehicle ownerId={r.ownerId} /></g></g>
            </g>
          ))}
          {!longShots.length ? <text x="300" y="110" textAnchor="middle" className="pr-sign">HOOK'S EMPTY</text> : null}
        </svg>
        <ul className="pr-yard-list">
          {longShots.map(r => <li key={r.ownerId}><b>{name(r.ownerId)}</b> ({recordOf(r)}) · {pct(odds.get(r.ownerId)?.odds)} in {SIMULATIONS.toLocaleString("en-US")} simulations.<small>Mathematically alive: some combination of results still gets them in.</small></li>)}
        </ul>
      </article>

      <article className="pr-yard-zone zone-paddock">
        <header><h3><EditableText id="race.yard.paddock.title" fallback="The Paddock" /></h3><p><EditableText id="race.yard.paddock.sub" fallback="Playoff spot mathematically clinched." /></p></header>
        <svg viewBox="0 0 900 220" className="pr-yard-scene" role="img" aria-label={clinched.length ? `Clinched: ${clinched.map(r => name(r.ownerId)).join(", ")}` : "Nobody has clinched yet"}>
          <rect width="900" height="220" fill="#e4d4b2" />
          <rect y="186" width="900" height="34" fill="#3a3330" />
          <path d="M20 186 V60 L450 20 L880 60 V186" fill="#f6efdf" stroke="#1a1a1a" strokeWidth="4" />
          <rect x="20" y="52" width="860" height="22" fill="url(#pr-yard-check)" />
          <defs><pattern id="pr-yard-check" width="22" height="22" patternUnits="userSpaceOnUse"><rect width="22" height="22" fill="#f6efdf" /><rect width="11" height="11" fill="#1a1a1a" /><rect x="11" y="11" width="11" height="11" fill="#1a1a1a" /></pattern></defs>
          {clinched.slice(0, 6).map((r, i) => (
            <g key={r.ownerId} transform={`translate(${450 - (Math.min(6, clinched.length) - 1) * 70 + i * 140} 186)`}><g transform="scale(1.05)"><Vehicle ownerId={r.ownerId} /></g></g>
          ))}
          {!clinched.length ? <text x="450" y="140" textAnchor="middle" className="pr-sign">NOBODY'S PARKED YET</text> : null}
        </svg>
        <ul className="pr-yard-list">
          {clinched.map(r => <li key={r.ownerId}><b>{name(r.ownerId)}</b> ({recordOf(r)}) · clinched in Week {firstWeek(r.ownerId, "clinched")}{v[r.ownerId].bye === "clinched" ? " · bye locked up too" : ""}.</li>)}
          {nearlyIn.map(r => <li key={r.ownerId} className="is-near"><b>{name(r.ownerId)}</b> ({recordOf(r)}) · {pct(odds.get(r.ownerId)?.odds)} in simulations, but <em>not</em> mathematically clinched.<small>Some combination of results still leaves them level on wins with enough teams that a tiebreak would decide it. The paddock only takes teams that need no tiebreak at all.</small></li>)}
        </ul>
      </article>
    </div>
  );
}
