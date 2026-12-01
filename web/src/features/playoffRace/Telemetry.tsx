import { Link } from "react-router-dom";
import type { ScenarioRow } from "../../lib/playoffScenario";
import { Vehicle, vehicleFor } from "./vehicles";
import { form, movers, recordOf, remainingFor, type Certainty } from "./raceEngine";
import { explainPath } from "./explain";
import { pitQuip } from "./copy";
import { pct, type RaceModel } from "./useRaceModel";

const STATUS_LABEL: Record<Certainty, string> = { clinched: "Clinched", eliminated: "Eliminated", alive: "Racing" };

export function statusWord(model: RaceModel, ownerId: string, odds: ScenarioRow | undefined): { word: string; tone: string } {
  const v = model.current.verdicts[ownerId]?.playoff ?? "alive";
  if (v !== "alive") return { word: STATUS_LABEL[v], tone: v };
  if (odds && odds.odds >= 0.995) return { word: "Virtually in", tone: "safe" };
  if (odds && odds.odds < 0.1) return { word: "Long shot", tone: "longshot" };
  return { word: "Racing", tone: "alive" };
}

function cutoffLine(gamesBack: number, seed: number, playoffTeams: number): string {
  const g = Math.abs(gamesBack), n = g === 1 ? "1 game" : `${g % 1 ? g.toFixed(1) : g} games`;
  if (seed <= playoffTeams) return gamesBack < 0 ? `${n} clear of 7th` : "Level with 7th, ahead on tiebreak";
  return gamesBack === 0 ? "Level with 6th, behind on tiebreak" : `${n} behind 6th`;
}

export function TelemetryCards({ model, odds, focusId, onFocus }: {
  model: RaceModel; odds: Map<string, ScenarioRow>; focusId: string | null; onFocus: (id: string) => void;
}) {
  const snap = model.snapshots[model.snapshots.length - 1];
  const moves = new Map(movers(model.stock, model.teams.map(t => t.ownerId), 3).map(m => [m.ownerId, m.change]));
  const P = model.rules.playoffTeams;
  // Games back measured to the first team out for teams inside the line, to 6th for those outside.
  const seventh = snap.table[P], sixth = snap.table[P - 1];
  return (
    <ol className="pr-cards">
      {snap.table.map(row => {
        const team = model.byId.get(row.ownerId)!, o = odds.get(row.ownerId), spec = vehicleFor(row.ownerId, team.name);
        const st = statusWord(model, row.ownerId, o);
        const gb = row.seed <= P ? -(row.wins - (seventh?.wins ?? row.wins)) : sixth.wins - row.wins;
        const last3 = form(model.games, row.ownerId, model.latestWeek, 3);
        const rem = remainingFor(model.games, row.ownerId, model.latestWeek);
        const change = moves.get(row.ownerId) ?? 0;
        return (
          <li key={row.ownerId}>
            <button type="button" className={`pr-card tone-${st.tone} ${focusId === row.ownerId ? "is-focus" : ""} ${row.seed === P ? "is-cut" : ""}`}
              onClick={() => onFocus(row.ownerId)} aria-pressed={focusId === row.ownerId}
              aria-label={`${team.name}, seed ${row.seed}, ${recordOf(row)}. ${st.word}. Show on the track and open the pit report.`}>
              <span className="pr-card-head">
                <span className="pr-card-seed">{row.seed}</span>
                <span className="pr-card-name">{team.name}<small>{team.ownerName} · No. {spec.number}</small></span>
                <svg className="pr-card-car" viewBox="-66 -70 132 76" aria-hidden="true"><Vehicle ownerId={row.ownerId} wrecked={model.current.verdicts[row.ownerId]?.playoff === "eliminated"} /></svg>
              </span>
              <span className={`pr-stamp tone-${st.tone}`}>{st.word}</span>
              <span className="pr-card-grid">
                <span><b>{recordOf(row)}</b><i>Record</i></span>
                <span><b>{o ? pct(o.odds) : "—"}</b><i>Playoff odds</i></span>
                <span><b>{o && model.rules.byes ? pct(o.bye) : "—"}</b><i>Bye odds</i></span>
                <span><b>{row.pf.toFixed(1)}</b><i>Points for</i></span>
                <span><b>{row.streak ?? "—"}</b><i>Streak</i></span>
                <span><b className={change > 0 ? "up" : change < 0 ? "down" : ""}>{change > 0 ? "▲" : change < 0 ? "▼" : ""}{Math.abs(change).toFixed(1)}</b><i>3-wk stock</i></span>
              </span>
              <span className="pr-card-line">{cutoffLine(gb, row.seed, P)}</span>
              <span className="pr-card-foot">
                <span className="pr-form" aria-label={`Last ${last3.length}: ${last3.join(" ")}`}>{last3.map((r, i) => <i key={i} className={`r-${r}`}>{r}</i>)}</span>
                <span className="pr-rem">{rem.length ? rem.map(g => {
                  const opp = g.home_owner_id === row.ownerId ? g.away_owner_id! : g.home_owner_id!;
                  return <span key={g.matchup_id} title={`Week ${g.week}: ${model.byId.get(opp)?.name}`}>W{g.week} {model.byId.get(opp)?.tag}</span>;
                }) : <span>Schedule done</span>}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function PitReport({ model, odds, ownerId, onClose }: { model: RaceModel; odds: Map<string, ScenarioRow>; ownerId: string; onClose: () => void }) {
  const team = model.byId.get(ownerId);
  if (!team) return null;
  const s = team.standing, row = model.snapshots[model.snapshots.length - 1].table.find(r => r.ownerId === ownerId)!;
  const spec = vehicleFor(ownerId, team.name), o = odds.get(ownerId);
  const name = (id: string) => model.byId.get(id)?.name ?? id;
  const pfRank = [...model.teams].sort((a, b) => (b.standing.points_for ?? 0) - (a.standing.points_for ?? 0)).findIndex(t => t.ownerId === ownerId) + 1;
  const leagueAvg = model.picture?.league_model.mean ?? null;
  const verdict = model.current.verdicts[ownerId]?.playoff ?? "alive";
  const path = explainPath(ownerId, model.current, name, { byesExist: model.rules.byes > 0, divisionByes: !!model.rules.divisions });
  const rem = remainingFor(model.games, ownerId, model.latestWeek);
  const rec = (id: string) => { const r = model.snapshots[model.snapshots.length - 1].table.find(x => x.ownerId === id); return r ? recordOf(r) : ""; };
  const quip = pitQuip({ ownerId, status: verdict, odds: o?.odds ?? null, seed: row.seed, luck: s.schedule_luck, allPlayPct: s.all_play_win_pct, winPct: s.win_pct ?? 0, pfRank, streak: s.current_streak });
  const tieNote = row.tiebreakOverNext === "head-to-head" ? "Ahead of the team below on head-to-head." :
    row.tiebreakOverNext === "division-record" ? "Ahead of the team below on division record." :
    row.tiebreakOverNext === "points" ? "Ahead of the team below on total points." :
    row.tiebreakOverNext === "division" ? "Seeded up as a division leader." : null;
  return (
    <section className="pr-pit" aria-labelledby="pr-pit-title">
      <header>
        <svg className="pr-pit-car" viewBox="-70 -74 140 80" aria-hidden="true"><Vehicle ownerId={ownerId} wrecked={verdict === "eliminated"} /></svg>
        <div>
          <p className="pr-kicker">Pit-crew report · No. {spec.number} · {spec.nickname}</p>
          <h3 id="pr-pit-title">{team.name}</h3>
          <p className="pr-pit-sub">{team.ownerName} · Seed {row.seed} · {recordOf(row)} · <Link to={`/owners/${ownerId}`}>Owner page</Link></p>
        </div>
        <button type="button" className="pr-x" onClick={onClose} aria-label="Close pit report">×</button>
      </header>
      <p className="pr-quip"><span>Crew chief:</span> “{quip}”</p>
      <div className="pr-pit-cols">
        <div>
          <h4>Engine (scoring)</h4>
          <ul>
            <li><b>{(s.points_for ?? 0).toFixed(2)}</b> points, {ordinal(pfRank)} in the league{s.avg_score != null && leagueAvg != null ? `; ${s.avg_score.toFixed(1)} a week against a league average of ${leagueAvg.toFixed(1)}` : ""}.</li>
            <li>All-play record <b>{s.all_play_record}</b>: how they'd have done playing every team every week.</li>
            {s.coefficient_of_variation != null ? <li>Weekly scores ranged {s.low_score?.toFixed(1)}–{s.high_score?.toFixed(1)}.</li> : null}
          </ul>
        </div>
        <div>
          <h4>Road conditions (schedule)</h4>
          <ul>
            {s.expected_wins != null && s.schedule_luck != null ? <li>Scoring deserved about <b>{s.expected_wins.toFixed(1)}</b> wins against an average schedule; they have {row.wins}. Schedule luck <b className={s.schedule_luck > 0 ? "up" : s.schedule_luck < 0 ? "down" : ""}>{s.schedule_luck > 0 ? "+" : ""}{s.schedule_luck.toFixed(2)}</b> wins.</li> : null}
            {s.sos_points != null ? <li>Opponents have scored {Math.abs(s.sos_points).toFixed(1)} points a week {s.sos_points >= 0 ? "more" : "less"} than the league average against them.</li> : null}
            <li>Still to play: {rem.length ? rem.map(g => { const opp = g.home_owner_id === ownerId ? g.away_owner_id! : g.home_owner_id!; return `Week ${g.week} ${name(opp)} (${rec(opp)})`; }).join(", ") : "nobody. Regular season done."}</li>
          </ul>
        </div>
        <div>
          <h4>Outlook</h4>
          <ul>
            <li><b>{path.headline}</b></li>
            {path.lines.map(l => <li key={l}>{l}</li>)}
            {path.bye ? <li>{path.bye}</li> : null}
            {o ? <li>Model: <b>{pct(o.odds)}</b> to make the playoffs, <b>{pct(o.bye)}</b> for a bye, in {model.baseline ? "3,000" : "0"} simulations.</li> : null}
            {tieNote ? <li>{tieNote}</li> : null}
          </ul>
        </div>
      </div>
    </section>
  );
}

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}
