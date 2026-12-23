import { useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import type { BracketSlot, BracketTeam, FullBracket, FullSlot, FullWeek } from "../../lib/bracket.mjs";
import { points } from "../../lib/format";
import "./playoffs.css";

const SHORT: Record<string, string> = { "Round 1": "Round 1", Semifinals: "Semis", Championship: "Final" };

type AnySlot = (BracketSlot | FullSlot) & { stage?: string | null };
type LaneKey = "title" | "placement" | "ladder";

const LANES: { key: LaneKey; name: string; week: string; note: (b: FullBracket) => string }[] = [
  { key: "title", name: "Title", week: "", note: (b) => `Seeds 1–${b.teams}` },
  { key: "placement", name: "Places", week: "Placement games", note: () => "3rd and 5th place" },
  { key: "ladder", name: "Ladder", week: "Consolation ladder", note: (b) => (b.ladderTeams ? `Seeds ${b.teams + 1}–${b.teams + b.ladderTeams}` : "") },
];

/**
 * Every team's postseason on one board. Weeks run left to right; three lanes
 * run across them: the title bracket, the placement games (3rd and 5th) and
 * the consolation ladder for the teams that missed the playoffs.
 *
 * Wide screens get the whole board. Phones, and the Home card, get one week
 * at a time with week tabs, opening on the week being played.
 */
export function FullBracketBoard({ bracket, compact = false }: { bracket: FullBracket; compact?: boolean }) {
  const startWeek = bracket.currentWeek ?? bracket.weeks[bracket.weeks.length - 1].week;
  const [week, setWeek] = useState(startWeek);
  const shown = bracket.weeks.find((w) => w.week === week) ?? bracket.weeks[0];
  return (
    <div className={`fb${compact ? " fb-compact" : ""}`}>
      {!compact ? <Board bracket={bracket} /> : null}
      <div className="fb-weekview">
        <div className="fb-tabs" role="tablist" aria-label="Postseason weeks">
          {bracket.weeks.map((w) => (
            <button key={w.week} type="button" role="tab" aria-selected={w.week === week} className="fb-tab" onClick={() => setWeek(w.week)}>
              <b>{SHORT[w.name] ?? w.name}</b><small>Week {w.week}{w.week === bracket.currentWeek ? " · now" : ""}</small>
            </button>
          ))}
        </div>
        <WeekPanel bracket={bracket} week={shown} />
        <Champion bracket={bracket} />
      </div>
    </div>
  );
}

/** The full grid for wide screens. */
function Board({ bracket }: { bracket: FullBracket }) {
  return (
    <div className="fb-board" style={{ "--fb-weeks": bracket.weeks.length } as CSSProperties}>
      <div className="fb-corner" />
      {bracket.weeks.map((w) => (
        <div key={w.week} className={`fb-colhead${w.week === bracket.currentWeek ? " is-now" : ""}`}>
          <b>{w.name}</b><small>Week {w.week}{w.week === bracket.currentWeek ? " · now" : ""}</small>
        </div>
      ))}
      <div className="fb-colhead"><b>Finish</b><small>Week {bracket.titleWeek}</small></div>
      {LANES.map((lane) => (
        <div key={lane.key} className="fb-lanerow" style={{ display: "contents" }}>
          <div className={`fb-lane fb-lane-${lane.key}`}><b>{lane.name}</b><small>{lane.note(bracket)}</small></div>
          {bracket.weeks.map((w) => (
            <div key={w.week} className={`fb-cell fb-cell-${lane.key}${w.week === bracket.currentWeek ? " is-now" : ""}`}>
              <LaneSlots bracket={bracket} week={w} lane={lane.key} />
            </div>
          ))}
          <div className={`fb-cell fb-finish fb-cell-${lane.key}`}>
            {lane.key === "title" ? <Champion bracket={bracket} /> : <FinishList bracket={bracket} lane={lane.key} />}
          </div>
        </div>
      ))}
    </div>
  );
}

function LaneSlots({ bracket, week, lane }: { bracket: FullBracket; week: FullWeek; lane: LaneKey }) {
  if (lane === "title") {
    return <>{week.title.map((s) => <Slot key={s.index} slot={s} season={bracket.season} lane="title" />)}</>;
  }
  const slots = lane === "placement" ? week.placement : week.ladder;
  const pending = lane === "ladder" ? week.ladderPending : 0;
  if (!slots.length && !pending) return <p className="fb-quiet">No games this week</p>;
  return (
    <>
      {slots.map((s, i) => <Slot key={s.matchup_id ?? `${lane}-${i}`} slot={s} season={bracket.season} lane={lane} />)}
      {pending ? <div className="fb-pending">{pending} games, matched up after Week {week.week - 1}</div> : null}
    </>
  );
}

/** One week, every lane: the phone layout and the Home card. */
function WeekPanel({ bracket, week }: { bracket: FullBracket; week: FullWeek }) {
  return (
    <div className="fb-week" role="tabpanel" aria-label={`${week.name}, week ${week.week}`}>
      {LANES.map((lane) => (
        <section key={lane.key} className={`fb-weeklane fb-cell-${lane.key}`}>
          <h4><span className={`fb-dot fb-dot-${lane.key}`} />{lane.key === "title" ? `${week.name} · title bracket` : lane.week}<small>{lane.note(bracket)}</small></h4>
          <div className="fb-weekslots">
            <LaneSlots bracket={bracket} week={week} lane={lane.key} />
          </div>
        </section>
      ))}
    </div>
  );
}

function Champion({ bracket }: { bracket: FullBracket }) {
  const c = bracket.champion;
  return (
    <div className={`fb-champ${c ? " is-crowned" : ""}`}>
      <svg viewBox="0 0 64 64" aria-hidden="true" className="fb-trophy">
        <path d="M18 8h28v10c0 10-6 18-14 18S18 28 18 18z" />
        <path d="M18 12H9c0 9 5 14 11 14M46 12h9c0 9-5 14-11 14" fill="none" strokeWidth="3" />
        <path d="M28 36h8v8h-8zM20 46h24v8H20z" />
      </svg>
      <div>
        {c ? <Link to={`/owners/${c.owner_id}`} className="fb-champ-name">{c.team_name}</Link> : <b className="fb-champ-name">Champion to be decided</b>}
        <span>{c ? `${bracket.season} champion${c.seed ? `, the ${c.seed} seed` : ""}` : `${bracket.alive.length} teams alive · final in Week ${bracket.titleWeek}`}</span>
      </div>
    </div>
  );
}

function FinishList({ bracket, lane }: { bracket: FullBracket; lane: "placement" | "ladder" }) {
  const range = lane === "placement" ? [3, bracket.teams] : [bracket.teams + 1, bracket.teams + bracket.ladderTeams];
  if (!bracket.finish) return <p className="fb-quiet">Places {range[0]}–{range[1]} are set after Week {bracket.titleWeek}</p>;
  const rows = bracket.finish.filter((f) => f.place >= range[0] && f.place <= range[1]);
  return (
    <ol className="fb-places">
      {rows.map((f) => <li key={f.owner_id}><b>{f.place}</b><Link to={`/owners/${f.owner_id}`}>{f.team_name}</Link></li>)}
    </ol>
  );
}

function Slot({ slot, season, lane }: { slot: AnySlot; season: number; lane: LaneKey }) {
  const live = slot.status === "final" || slot.status === "scheduled";
  const tag = lane === "placement" ? slot.stage : null;
  const body = (
    <>
      {tag ? <span className="fb-tag">{tag}</span> : null}
      <Row team={slot.top} slot={slot} placeholder={slot.from?.[0]} />
      {slot.status === "bye" ? <div className="fb-row fb-row-note">First-round bye</div> : <Row team={slot.bottom} slot={slot} placeholder={slot.from?.[1]} />}
    </>
  );
  const cls = `fb-slot fb-slot-${lane} is-${slot.status}`;
  return live ? (
    <Link to={`/seasons/${season}/weeks/${slot.week}`} className={cls} aria-label={slotLabel(slot)}>{body}</Link>
  ) : (
    <div className={cls} role="group" aria-label={slotLabel(slot)}>{body}</div>
  );
}

function Row({ team, slot, placeholder }: { team: BracketTeam | null; slot: AnySlot; placeholder?: string | null }) {
  if (!team) return <div className="fb-row fb-row-note">{placeholder ?? "To be decided"}</div>;
  const won = slot.status === "final" && slot.winner === team.owner_id;
  const lost = slot.status === "final" && !!slot.winner && slot.winner !== team.owner_id;
  return (
    <div className={`fb-row${won ? " is-won" : ""}${lost ? " is-lost" : ""}`}>
      <span className="fb-seed">{team.seed ?? ""}</span>
      <span className="fb-team">{team.team_name}</span>
      <span className="fb-score">{team.score != null ? points(team.score, 2) : ""}</span>
    </div>
  );
}

function slotLabel(slot: AnySlot): string {
  const name = (t: BracketTeam | null) => (t ? `${t.seed ? `${t.seed} seed ` : ""}${t.team_name}` : "to be decided");
  const stage = slot.stage ? `${slot.stage}: ` : "";
  if (slot.status === "bye") return `${name(slot.top)}, first-round bye`;
  const score = slot.status === "final" ? `, ${points(slot.top?.score ?? 0, 2)} to ${points(slot.bottom?.score ?? 0, 2)}` : "";
  return `${stage}${name(slot.top)} versus ${name(slot.bottom)}${score}`;
}
