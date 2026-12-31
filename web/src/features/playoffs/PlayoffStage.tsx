import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { teamRoad, type BracketSlot, type BracketTeam, type FullBracket, type FullSlot, type TeamRoad } from "../../lib/bracket.mjs";
import { useHeadToHead, useOwnerIndex } from "../../lib/data";
import { points } from "../../lib/format";
import type { H2HRecord, OwnerIndexRow, SeasonPayload } from "../../lib/types";
import { Vehicle } from "../playoffRace/vehicles";
import { Trophy } from "../wrapped/objects";
import { titleGame } from "../../lib/titleFight.mjs";
import { TitleFight } from "./TitleFight";
import "./stage.css";

/**
 * The playoffs, as the front page: the title bracket drawn as two roads that
 * meet at the trophy, every owner in their own car. Tap a team to light its
 * road; tap a game for the face-off. Everyone outside the title bracket sits
 * on the quiet lower deck underneath.
 */

type Game = BracketSlot | FullSlot;
type Pick = { kind: "week" } | { kind: "game"; key: string } | { kind: "team"; owner: string };

const slotKey = (round: number, index: number) => `t-${round}-${index}`;
const sideKey = (g: FullSlot) => `s-${g.week}-${g.matchup_id ?? `${g.stage}-${g.top?.seed ?? "x"}-${g.bottom?.seed ?? "x"}`}`;

export function PlayoffStage({ bracket, season, kicker, title, deck, actions, pickMatchupId }: {
  bracket: FullBracket;
  season: SeasonPayload;
  kicker: ReactNode;
  title: ReactNode;
  deck?: ReactNode;
  actions?: ReactNode;
  /** The site's "matchup to watch", used as the first face-off when it's a title game. */
  pickMatchupId?: string | null;
}) {
  const rounds = bracket.rounds;
  const finalRound = rounds.length - 1;
  // Once both finalists are known, the championship takes over the top.
  const showdown = titleGame(bracket);
  const sideGames = useMemo<FullSlot[]>(() => {
    // Once the title is decided, keep showing the last week's other games.
    const week = bracket.currentWeek ?? bracket.titleWeek;
    const thisWeek = bracket.weeks.find((w) => w.week === week) ?? null;
    return thisWeek ? [...thisWeek.placement, ...thisWeek.ladder] : [];
  }, [bracket]);

  // Every game on the page, by key, so the panel can show any of them.
  const games = useMemo(() => {
    const map = new Map<string, Game>();
    rounds.forEach((round, r) => round.slots.forEach((slot) => map.set(slotKey(r, slot.index), slot)));
    bracket.weeks.forEach((w) => [...w.placement, ...w.ladder].forEach((g) => map.set(sideKey(g), g)));
    return map;
  }, [rounds, bracket.weeks]);

  // This week's title games, all of them, side by side.
  const weekGames = useMemo(() => {
    const r = rounds.findIndex((round) => round.week === bracket.currentWeek);
    if (r < 0) return [];
    const list = rounds[r].slots.filter((g) => g.status !== "bye").map((g) => ({ key: slotKey(r, g.index), game: g }));
    // The site's matchup to watch goes first.
    return list.sort((a, b) => Number(b.game.matchup_id === pickMatchupId) - Number(a.game.matchup_id === pickMatchupId));
  }, [rounds, bracket.currentWeek, pickMatchupId]);

  const firstPick = useMemo<Pick | null>(() => {
    if (bracket.champion) return { kind: "team", owner: bracket.champion.owner_id };
    // The championship poster already is this week's face-off.
    return weekGames.length && !showdown ? { kind: "week" } : null;
  }, [weekGames, bracket.champion, showdown]);

  // Follow the default until the visitor picks something themselves.
  const [chosen, setChosen] = useState<Pick | null>(null);
  const pick = chosen ?? firstPick;
  const setPick = (next: Pick | null | ((p: Pick | null) => Pick | null)) => setChosen((p) => (typeof next === "function" ? next(p ?? firstPick) : next));
  const pickedOwner = pick?.kind === "team" ? pick.owner : null;
  const road = useMemo(() => (pickedOwner ? teamRoad(bracket, pickedOwner) : null), [bracket, pickedOwner]);

  const owners = useOwnerIndex();
  const ownerRows = owners.state === "ready" ? owners.data : [];

  const left = (r: number) => rounds[r].slots.slice(0, rounds[r].slots.length / 2);
  const right = (r: number) => rounds[r].slots.slice(rounds[r].slots.length / 2);
  const sideRounds = rounds.slice(0, finalRound).map((_, r) => r);

  const matchProps = (r: number, slot: BracketSlot, mirror: boolean) => ({
    slot, mirror, round: rounds[r].name, keyId: slotKey(r, slot.index),
    current: rounds[r].week === bracket.currentWeek,
    selected: pick?.kind === "game" && pick.key === slotKey(r, slot.index),
    spotlight: road,
    onGame: () => setPick({ kind: "game", key: slotKey(r, slot.index) }),
    onTeam: (owner: string) => setPick((p) => (p?.kind === "team" && p.owner === owner ? firstPick : { kind: "team", owner })),
    eliminated: bracket.eliminated,
  });

  const boardRef = useRef<HTMLDivElement>(null);
  const wires = useWires(boardRef, bracket, road);
  const final = rounds[finalRound].slots[0];

  return (
    <section className="ps" aria-labelledby="ps-title">
      {showdown ? (
        <TitleFight game={showdown} bracket={bracket} season={season} kicker={kicker} actions={actions}
          tape={<Tape a={formOf(season, showdown.top.owner_id)} b={formOf(season, showdown.bottom.owner_id)} />} />
      ) : (
        <div className="ps-head">
          <p className="ps-kicker">{kicker}</p>
          <h1 id="ps-title" className="ps-title">{title}</h1>
          {deck}
          {actions ? <div className="ps-actions">{actions}</div> : null}
        </div>
      )}

      <div className={`ps-board${road ? " is-spotlit" : ""}`} ref={boardRef} data-rounds={finalRound}>
        <svg className="ps-wires" aria-hidden="true" width="100%" height="100%">
          {wires.map((w) => (
            <path key={w.id} d={w.d} pathLength={1} className={`ps-wire is-${w.state}${w.lit ? " is-lit" : ""}`} style={{ ["--delay" as string]: `${w.round * 0.28}s` }} />
          ))}
        </svg>
        {sideRounds.map((r) => (
          <div className={`ps-col ps-l ps-r${r}`} key={`l${r}`} style={{ gridArea: `l${r}` }}>
            <p className="ps-round-name">{rounds[r].name}<small>Week {rounds[r].week}</small></p>
            {left(r).map((slot) => <Match key={slot.index} {...matchProps(r, slot, false)} />)}
          </div>
        ))}
        <div className="ps-center" style={{ gridArea: "c" }}>
          <div className={`ps-cup${bracket.champion ? " is-won" : ""}`}><Trophy size={84} tone="gold" /></div>
          <p className="ps-round-name">Championship<small>Week {rounds[finalRound].week}</small></p>
          <Match {...matchProps(finalRound, final, false)} isFinal />
          {bracket.champion ? (
            <p className="ps-champ"><span>{bracket.season} champions</span>{bracket.champion.team_name}</p>
          ) : null}
        </div>
        {sideRounds.slice().reverse().map((r) => (
          <div className={`ps-col ps-rt ps-r${r}`} key={`r${r}`} style={{ gridArea: `r${r}` }}>
            <p className="ps-round-name">{rounds[r].name}<small>Week {rounds[r].week}</small></p>
            {right(r).map((slot) => <Match key={slot.index} {...matchProps(r, slot, true)} />)}
          </div>
        ))}
      </div>

      <div className="ps-panel" aria-live="polite">
        {pick && pick.kind !== "week" && weekGames.length && !showdown ? (
          <button type="button" className="ps-back" onClick={() => setPick({ kind: "week" })}>
            ‹ Back to both {rounds.find((r) => r.week === bracket.currentWeek)?.name.toLowerCase() ?? "games"}
          </button>
        ) : null}
        {pick?.kind === "week" ? (
          <div className={`ps-week${weekGames.length > 1 ? " is-pair" : ""}`}>
            {weekGames.map(({ key, game }) => (
              <FaceOff key={key} game={game} gameKey={key} bracket={bracket} season={season} owners={ownerRows} compact
                onTeam={(owner) => setPick({ kind: "team", owner })} onOpen={() => setPick({ kind: "game", key })} />
            ))}
          </div>
        ) : pick?.kind === "team" ? (
          <TeamPanel owner={pick.owner} road={road} bracket={bracket} season={season} owners={ownerRows}
            sideGame={sideGames.find((g) => g.top?.owner_id === pick.owner || g.bottom?.owner_id === pick.owner) ?? null}
            onGame={(key) => setPick({ kind: "game", key })} gameKeyOf={(g) => [...games.entries()].find(([, x]) => x === g)?.[0] ?? null} />
        ) : pick?.kind === "game" && games.get(pick.key) ? (
          <FaceOff game={games.get(pick.key)!} gameKey={pick.key} bracket={bracket} season={season} owners={ownerRows}
            onTeam={(owner) => setPick({ kind: "team", owner })} />
        ) : (
          <p className="ps-hint">Tap any team to light up its road to the trophy.</p>
        )}
      </div>

      <LowerBracket bracket={bracket} pickKey={pick?.kind === "game" ? pick.key : null} litOwner={pickedOwner}
        onGame={(key) => setPick({ kind: "game", key })}
        onTeam={(owner) => setPick((p) => (p?.kind === "team" && p.owner === owner ? firstPick : { kind: "team", owner }))} />
    </section>
  );
}

const short = (round: string) => (round === "Semifinals" ? "Semifinal" : round === "Championship" ? "Final" : round);

/**
 * Everyone else: the games for places (teams knocked out of the title
 * bracket) and the consolation ladder (seeds outside the playoffs), week by
 * week, drawn in the same cards as the title bracket but quieter.
 */
function LowerBracket({ bracket, pickKey, litOwner, onGame, onTeam }: {
  bracket: FullBracket; pickKey: string | null; litOwner: string | null;
  onGame: (key: string) => void; onTeam: (owner: string) => void;
}) {
  const hasPlaces = bracket.weeks.some((w) => w.placement.length);
  const hasLadder = bracket.weeks.some((w) => w.ladder.length || w.ladderPending);
  if (!hasPlaces && !hasLadder) return null;
  const lo = bracket.teams + 1;
  const hi = bracket.teams + bracket.ladderTeams;
  const lanes = [
    hasPlaces ? { key: "placement" as const, name: "Playing for places", note: "Knocked out of the title bracket" } : null,
    hasLadder ? { key: "ladder" as const, name: "Consolation ladder", note: bracket.ladderTeams ? `Seeds ${lo}–${hi}` : "Teams that missed the playoffs" } : null,
  ].filter((x): x is NonNullable<typeof x> => !!x);
  return (
    <div className="ps-lower">
      <p className="ps-lower-title">The rest of the bracket</p>
      <div className="ps-lower-grid" style={{ ["--weeks" as string]: bracket.weeks.length }}>
        <span className="ps-lower-corner" aria-hidden="true" />
        {bracket.weeks.map((w) => (
          <p key={w.week} className={`ps-lower-week${w.week === bracket.currentWeek ? " is-now" : ""}`}>Week {w.week}<small>{w.name}</small></p>
        ))}
        {lanes.map((lane) => (
          <div key={lane.key} className="ps-lower-row" style={{ display: "contents" }}>
            <p className={`ps-lower-lane is-${lane.key}`}><b>{lane.name}</b><small>{lane.note}</small></p>
            {bracket.weeks.map((w) => {
              const list = lane.key === "placement" ? w.placement : w.ladder;
              const pending = lane.key === "ladder" ? w.ladderPending : 0;
              return (
                <div key={w.week} className={`ps-lower-cell${w.week === bracket.currentWeek ? " is-now" : ""}`} data-week={`Week ${w.week}`}>
                  {list.map((g) => (
                    <Match key={sideKey(g)} slot={g as unknown as BracketSlot} mirror={false} keyId={sideKey(g)}
                      round={lane.key === "placement" ? `For ${g.stage}` : "Consolation"}
                      tag={lane.key === "placement" ? `For ${g.stage}` : null}
                      current={w.week === bracket.currentWeek} selected={pickKey === sideKey(g)}
                      spotlight={null} litOwner={litOwner} eliminated={{}} small
                      onGame={() => onGame(sideKey(g))} onTeam={onTeam} />
                  ))}
                  {Array.from({ length: pending }, (_, i) => (
                    <p key={`p${i}`} className="ps-lower-pending">Set once week {w.week - 1} is final</p>
                  ))}
                  {!list.length && !pending ? <p className="ps-lower-empty">—</p> : null}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ games */

function Match({ slot, mirror, round, keyId, current, selected, spotlight, onGame, onTeam, eliminated, isFinal, small, tag, litOwner }: {
  slot: BracketSlot; mirror: boolean; round: string; keyId: string; current: boolean; selected: boolean;
  spotlight: TeamRoad | null; onGame: () => void; onTeam: (owner: string) => void;
  eliminated: Record<string, string>; isFinal?: boolean; small?: boolean; tag?: string | null; litOwner?: string | null;
}) {
  const live = slot.status === "scheduled" && (slot.top?.live != null || slot.bottom?.live != null);
  const label = slot.status === "bye" ? "Bye"
    : slot.status === "final" ? "Final"
    : live ? "Live"
    : current ? "This week"
    : `Week ${slot.week}`;
  const shown = tag ? (slot.status === "final" || live ? `${tag} · ${label}` : tag) : label;
  const onRoad = spotlight?.steps.some((s) => s.week === slot.week && s.index === slot.index);
  const playable = slot.status !== "bye" && !!(slot.top || slot.bottom);
  return (
    <div className={`ps-match is-${slot.status}${small ? " is-small" : ""}${current ? " is-current" : ""}${selected ? " is-selected" : ""}${onRoad ? " is-road" : ""}${isFinal ? " is-final" : ""}`} data-key={keyId}>
      {playable ? (
        <button type="button" className="ps-match-label" onClick={onGame} aria-pressed={selected}
          aria-label={`${round} face-off${slot.top && slot.bottom ? `: ${slot.top.team_name} vs ${slot.bottom.team_name}` : ""}`}>
          <span className={live ? "ps-live" : undefined}>{!small ? <span className="ps-match-round">{short(round)} · </span> : null}{shown}</span>
          <i aria-hidden="true">Face-off ›</i>
        </button>
      ) : (
        <p className="ps-match-label"><span>{!small ? <span className="ps-match-round">{short(round)} · </span> : null}{shown}</span></p>
      )}
      {[slot.top, slot.bottom].map((t, i) => {
        if (slot.status === "bye" && i === 1) return null;
        if (!t) return <p className="ps-team is-empty" key={i}>{slot.from?.[i] ?? "To be decided"}</p>;
        const won = slot.winner === t.owner_id && slot.status === "final";
        const lost = slot.status === "final" && slot.winner && slot.winner !== t.owner_id;
        const lit = spotlight?.owner_id === t.owner_id || litOwner === t.owner_id;
        const score = t.score ?? t.live ?? null;
        return (
          <button type="button" key={t.owner_id} onClick={() => onTeam(t.owner_id)} aria-pressed={lit}
            className={`ps-team${won ? " is-won" : ""}${lost ? " is-lost" : ""}${lit ? " is-lit" : ""}`}>
            <b className="ps-seed">{t.seed}</b>
            {!small ? (
              <svg className="ps-car" viewBox="-66 -70 132 76" aria-hidden="true">
                <g transform={mirror ? "scale(-1 1)" : undefined}><Vehicle ownerId={t.owner_id} wrecked={!!eliminated[t.owner_id] && !lit} /></g>
              </svg>
            ) : null}
            <span className="ps-name">{t.team_name}</span>
            {score != null ? <span className="ps-score">{points(score, 2)}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ wires */

interface Wire { id: string; d: string; state: "won" | "open"; lit: boolean; round: number }

/** Measures the drawn games and connects each one to the game its winner goes to. */
function useWires(ref: React.RefObject<HTMLDivElement | null>, bracket: FullBracket, road: TeamRoad | null): Wire[] {
  const [wires, setWires] = useState<Wire[]>([]);
  useLayoutEffect(() => {
    const board = ref.current;
    if (!board) return;
    const draw = () => {
      const box = board.getBoundingClientRect();
      const rect = (key: string) => {
        const el = board.querySelector<HTMLElement>(`[data-key="${key}"]`);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { l: r.left - box.left, r: r.right - box.left, t: r.top - box.top, b: r.bottom - box.top, cx: r.left - box.left + r.width / 2, cy: r.top - box.top + r.height / 2 };
      };
      const out: Wire[] = [];
      for (let r = 1; r < bracket.rounds.length; r++) {
        for (const slot of bracket.rounds[r].slots) {
          const to = rect(slotKey(r, slot.index));
          if (!to) continue;
          [0, 1].forEach((side) => {
            const feeder = bracket.rounds[r - 1].slots[slot.index * 2 + side];
            const from = feeder && rect(slotKey(r - 1, feeder.index));
            if (!from) return;
            const across = Math.abs(to.cx - from.cx) > Math.abs(to.cy - from.cy);
            let d: string;
            if (across) {
              const sx = to.cx > from.cx ? from.r : from.l;
              const ex = to.cx > from.cx ? to.l : to.r;
              const ey = r === bracket.rounds.length - 1 ? to.cy : to.t + (to.b - to.t) * (side ? 0.7 : 0.45);
              const mx = (sx + ex) / 2;
              d = `M${sx} ${from.cy} H${mx} V${ey} H${ex}`;
            } else {
              const sy = to.cy > from.cy ? from.b : from.t;
              const ey = to.cy > from.cy ? to.t : to.b;
              const ex = to.cx + (side ? 18 : -18);
              const my = (sy + ey) / 2;
              d = `M${from.cx} ${sy} V${my} H${ex} V${ey}`;
            }
            const done = !!feeder.winner && (feeder.status === "final" || feeder.status === "bye");
            const step = road?.steps[r - 1];
            const lit = !!step && step.index === feeder.index && (step.result === "won" || step.result === "bye" || step.result === "next" || step.result === "later");
            out.push({ id: `${r}-${slot.index}-${side}`, d, state: done ? "won" : "open", lit, round: r });
          });
        }
      }
      setWires(out);
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(board);
    return () => observer.disconnect();
  }, [ref, bracket, road]);
  return wires;
}

/* ------------------------------------------------------------------ panels */

interface Form {
  avg: number | null; high: number | null; low: number | null; winPct: number | null; vsAvg: string | null; vsAvgPct: number | null;
  last: { week: number; score: number; result: string }[]; record: string | null; seed: number | null;
}

function formOf(season: SeasonPayload, owner: string): Form {
  const row = season.standings.find((s) => s.owner_id === owner);
  const series = (season.weekly_series ?? []).filter((w) => w.owner_id === owner && w.score != null).sort((a, b) => a.week - b.week);
  const last = series.slice(-3).map((w) => ({ week: w.week, score: w.score as number, result: w.result as string }));
  return {
    avg: row?.avg_score ?? null,
    high: row?.high_score ?? null,
    low: row?.low_score ?? null,
    winPct: row?.win_pct ?? null,
    vsAvg: row?.vs_avg_record ?? null,
    vsAvgPct: row?.vs_avg_win_pct ?? null,
    last,
    record: row?.record ?? null,
    seed: row?.playoff_seed ?? null,
  };
}

function ownerOf(rows: OwnerIndexRow[], id: string) {
  return rows.find((o) => o.owner_id === id) ?? null;
}

function FaceOff({ game, gameKey, bracket, season, owners, onTeam, compact, onOpen }: {
  game: Game; gameKey: string; bracket: FullBracket; season: SeasonPayload; owners: OwnerIndexRow[]; onTeam: (owner: string) => void;
  compact?: boolean; onOpen?: () => void;
}) {
  const teams = [game.top, game.bottom];
  const both = !!(game.top && game.bottom);
  const h2h = useHeadToHead();
  const pair = both && h2h.state === "ready" ? findPair(h2h.data, game.top!.owner_id, game.bottom!.owner_id) : null;
  const isTitle = gameKey.startsWith("t-");
  const roundIndex = isTitle ? Number(gameKey.split("-")[1]) : -1;
  const round = isTitle ? bracket.rounds[roundIndex] : null;
  const stage = round?.name ?? ("stage" in game && game.stage ? (game.stage === "Consolation" ? "Consolation ladder" : `${game.stage} game`) : "Postseason");
  const next = !isTitle ? null
    : roundIndex === bracket.rounds.length - 1 ? "Winner is the champion."
    : roundIndex === bracket.rounds.length - 2 ? `Winner plays for the title in week ${bracket.titleWeek}.`
    : `Winner goes to the ${bracket.rounds[roundIndex + 1].name.toLowerCase()} in week ${bracket.rounds[roundIndex + 1].week}.`;
  const winner = game.status === "final" ? teams.find((t) => t?.owner_id === game.winner) : null;
  const loser = game.status === "final" ? teams.find((t) => t && t.owner_id !== game.winner) : null;

  return (
    <div className={`ps-face${compact ? " is-compact" : ""}`}>
      <p className="ps-panel-kicker">{stage} · week {game.week}{game.status === "final" ? " · final" : ""}
        {compact && onOpen ? <button type="button" className="ps-link ps-open" onClick={onOpen}>Full face-off ›</button> : null}</p>
      <div className="ps-face-grid">
        {teams.map((t, i) => t ? (
          <Side key={t.owner_id} team={t} form={formOf(season, t.owner_id)} owner={ownerOf(owners, t.owner_id)} mirror={i === 1} compact={compact}
            won={game.winner === t.owner_id && game.status === "final"} onTeam={onTeam} />
        ) : (
          <div className="ps-side is-empty" key={i}><p>{game.from?.[i] ?? "To be decided"}</p></div>
        ))}
        <p className="ps-vs" aria-hidden="true">vs</p>
        {both ? <Tape a={formOf(season, game.top!.owner_id)} b={formOf(season, game.bottom!.owner_id)} /> : null}
      </div>
      <ul className="ps-facts">
        {game.status === "scheduled" && (game.top?.live != null || game.bottom?.live != null) ? (
          <li>Live: {game.top?.team_name} {points(game.top?.live ?? 0, 2)}, {game.bottom?.team_name} {points(game.bottom?.live ?? 0, 2)}. Updates with each data refresh.</li>
        ) : null}
        {winner && loser ? (
          <li><b>{winner.team_name}</b> won {points(winner.score, 2)}–{points(loser.score, 2)}, by {points((winner.score ?? 0) - (loser.score ?? 0), 2)}.</li>
        ) : null}
        {pair ? <li>{pairLine(pair, game.top!, game.bottom!, isTitle)}</li> : both && h2h.state === "loading" ? <li className="ps-muted">Checking the all-time series…</li> : null}
        {next && game.status !== "final" ? <li>{next}</li> : null}
      </ul>
    </div>
  );
}

function Side({ team, form, owner, mirror, won, onTeam, compact }: {
  team: BracketTeam; form: Form; owner: OwnerIndexRow | null; mirror: boolean; won: boolean; onTeam: (o: string) => void; compact?: boolean;
}) {
  const max = Math.max(160, ...form.last.map((w) => w.score));
  const floor = 60;
  return (
    <button type="button" className={`ps-side${mirror ? " is-right" : ""}${won ? " is-won" : ""}`} onClick={() => onTeam(team.owner_id)}>
      <svg className="ps-side-car" viewBox="-66 -70 132 76" aria-hidden="true">
        <g transform={mirror ? "scale(-1 1)" : undefined}><Vehicle ownerId={team.owner_id} ornament={mirror ? -1 : 1} /></g>
      </svg>
      <span className="ps-side-name"><b>{team.seed}</b>{team.team_name}</span>
      <span className="ps-side-owner">{owner?.name ?? ""}{form.record ? ` · ${form.record}` : ""}{owner?.championships ? ` · ${owner.championships}× champ` : ""}</span>
      {compact ? null : <span className="ps-form-label">Last {form.last.length} games</span>}
      {compact ? null : <span className="ps-form" role="img" aria-label={`Last ${form.last.length} weeks: ${form.last.map((w) => points(w.score, 1)).join(", ")}`}>
        {form.last.map((w) => (
          <span key={w.week} className={`is-${(w.result || "").toLowerCase()}`} style={{ ["--h" as string]: `${Math.round(Math.max(6, ((w.score - floor) / (max - floor)) * 70))}%` }}>
            <i>{Math.round(w.score)}</i><small>Wk {w.week}</small>
          </span>
        ))}
      </span>}
    </button>
  );
}

/** Tale of the tape: regular-season numbers for both teams, the better one lit. */
function Tape({ a, b }: { a: Form; b: Form }) {
  const rows: [string, number | null, number | null, (v: number | null, f: Form) => string][] = [
    ["Regular season", a.winPct, b.winPct, (_, f) => f.record ?? "–"],
    ["Vs league average", a.vsAvgPct, b.vsAvgPct, (_, f) => f.vsAvg ?? "–"],
    ["Points per week", a.avg, b.avg, (v) => points(v, 1)],
    ["Best week", a.high, b.high, (v) => points(v, 1)],
    ["Worst week", a.low, b.low, (v) => points(v, 1)],
  ];
  return (
    <dl className="ps-tape">
      {rows.map(([label, x, y, fmt]) => {
        const edge = x != null && y != null && x !== y ? (x > y ? "a" : "b") : null;
        return (
          <div key={label}>
            <dd className={edge === "a" ? "is-edge" : undefined}>{fmt(x, a)}</dd>
            <dt>{label}</dt>
            <dd className={edge === "b" ? "is-edge" : undefined}>{fmt(y, b)}</dd>
          </div>
        );
      })}
    </dl>
  );
}

function findPair(all: Record<string, H2HRecord>, a: string, b: string): H2HRecord | null {
  return all[`${a}__${b}`] ?? all[`${b}__${a}`] ?? null;
}

function pairLine(pair: H2HRecord, a: BracketTeam, b: BracketTeam, titleGame: boolean) {
  const leftIsA = pair.left_owner_id === a.owner_id;
  const aw = leftIsA ? pair.overall.left_wins : pair.overall.right_wins;
  const bw = leftIsA ? pair.overall.right_wins : pair.overall.left_wins;
  const po = pair.playoff.games;
  const lead = aw === bw ? `All-time series is tied ${aw}–${bw}` : aw > bw ? `${a.team_name} lead the all-time series ${aw}–${bw}` : `${b.team_name} lead the all-time series ${bw}–${aw}`;
  const extra = po ? `, ${po} playoff meeting${po === 1 ? "" : "s"}` : titleGame ? ", first playoff meeting" : "";
  return <>{lead}{extra}. <Link to={`/head-to-head?a=${a.owner_id}&b=${b.owner_id}`} className="ps-link">Full rivalry</Link></>;
}

function TeamPanel({ owner, road, bracket, season, owners, sideGame, onGame, gameKeyOf }: {
  owner: string; road: TeamRoad | null; bracket: FullBracket; season: SeasonPayload; owners: OwnerIndexRow[];
  sideGame: FullSlot | null; onGame: (key: string) => void; gameKeyOf: (g: Game) => string | null;
}) {
  const row = season.standings.find((s) => s.owner_id === owner);
  const who = ownerOf(owners, owner);
  const name = (row?.team_name ?? owner).replace(/\s+/g, " ").replace(/^[•·.\s-]+/, "").trim();
  const status = !road ? (sideGame ? `On the consolation ladder this week.` : "Season over.")
    : road.status === "champion" ? `${bracket.season} champions.`
    : road.status === "out" ? `Out in the ${road.outRound === "Round 1" ? "first round" : road.outRound?.toLowerCase()}.${sideGame?.stage && sideGame.stage !== "Consolation" ? ` Playing for ${sideGame.stage} this week.` : ""}`
    : road.winsToTitle === 1 ? "One win from the title." : `${road.winsToTitle} wins from the title.`;
  const sideKey = sideGame ? gameKeyOf(sideGame) : null;
  return (
    <div className="ps-teampanel">
      <p className="ps-panel-kicker">{row?.playoff_seed ? `Seed ${row.playoff_seed}` : "Team"}{row?.record ? ` · ${row.record}` : ""}{who?.name ? ` · ${who.name}` : ""}</p>
      <h2 className="ps-panel-title">
        <Link to={`/owners/${owner}`} className="ps-link-quiet">{name}</Link>
      </h2>
      <p className="ps-status">{status}{who?.championships ? <span> {who.championships} title{who.championships === 1 ? "" : "s"} all-time.</span> : null}</p>
      {road ? (
        <ol className="ps-road">
          {road.steps.map((s) => (
            <li key={s.round} className={`is-${s.result}`}>
              <b>{s.round}</b>
              <span>{stepLine(s)}</span>
              {s.me && s.opponent && (s.result === "next" || s.result === "won" || s.result === "lost") ? (
                <button type="button" className="ps-link" onClick={() => onGame(slotKey(bracket.rounds.findIndex((r) => r.name === s.round), s.index))}>Face-off</button>
              ) : null}
            </li>
          ))}
        </ol>
      ) : sideKey ? (
        <p><button type="button" className="ps-link" onClick={() => onGame(sideKey)}>See this week's game</button></p>
      ) : null}
    </div>
  );
}

function stepLine(s: TeamRoad["steps"][number]): string {
  const opp = s.opponent ? `${s.opponent.team_name} (${s.opponent.seed})` : s.waitingOn?.toLowerCase() ?? "to be decided";
  switch (s.result) {
    case "bye": return "Earned a first-round bye";
    case "won": return `Beat ${opp}, ${points(s.me?.score, 2)}–${points(s.opponent?.score, 2)}`;
    case "lost": return `Lost to ${opp}, ${points(s.me?.score, 2)}–${points(s.opponent?.score, 2)}`;
    case "tied": return `Tied ${opp}`;
    case "next": return `Week ${s.week}: vs ${opp}`;
    default: return s.waitingOn ? `Week ${s.week}: vs the ${s.waitingOn.toLowerCase()}` : `Week ${s.week}`;
  }
}
