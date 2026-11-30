import { useMemo, useState } from "react";
import type { Picks, ScenarioRow } from "../../lib/playoffScenario";
import { enumerateVerdicts } from "./raceEngine";
import { explainPath } from "./explain";
import { useConditionalOdds } from "./useConditional";
import { pct, SIMULATIONS, type RaceModel } from "./useRaceModel";

const pp = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n * 100).toFixed(1)}`;

export function ScenarioMachine({ model, baseline, scenario, picks, setPicks, teamId, setTeamId }: {
  model: RaceModel; baseline: Map<string, ScenarioRow>; scenario: ScenarioRow[] | null;
  picks: Picks; setPicks: (p: Picks) => void; teamId: string; setTeamId: (id: string) => void;
}) {
  const name = (id: string) => model.byId.get(id)?.name ?? id;
  const weeks = useMemo(() => [...new Set(model.remaining.map(g => g.week))].sort((a, b) => a - b), [model]);
  const [shownWeek, setShownWeek] = useState(weeks[0] ?? 0);
  const table = model.snapshots[model.snapshots.length - 1].table;
  const enumeration = useMemo(() => enumerateVerdicts(table, model.remaining, model.rules, picks), [table, model, picks]);
  const picked = Object.keys(picks).length;
  const set = (id: string, v: "HOME" | "AWAY" | null) => { const next = { ...picks }; if (v) next[id] = v; else delete next[id]; setPicks(next); };
  const baseOrder = [...baseline.values()].sort((a, b) => b.odds - a.odds || b.wins - a.wins).map(r => r.ownerId);
  const unpicked = useMemo(() => model.remaining.filter(g => !picks[g.matchup_id]).map(g => g.matchup_id), [model, picks]);
  const { results, done } = useConditionalOdds(model, unpicked, picks);
  const rooting = useMemo(() => {
    const rows = [];
    for (const g of model.remaining) {
      const c = results.get(g.matchup_id);
      if (!c) continue;
      const ifHome = c.home.get(teamId)?.odds ?? 0, ifAway = c.away.get(teamId)?.odds ?? 0;
      rows.push({ g, delta: ifHome - ifAway, ifHome, ifAway });
    }
    return rows.filter(r => Math.abs(r.delta) >= 0.002).sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta)).slice(0, 8);
  }, [results, model, teamId]);
  const path = explainPath(teamId, enumeration, name, { byesExist: model.rules.byes > 0, divisionByes: !!model.rules.divisions });

  if (!model.remaining.length) return <p className="pr-empty">The regular season is over. The machine is unplugged until next year.</p>;
  if (!scenario) return <p className="pr-empty">The machine needs the scoring model, which this data snapshot doesn't have. It comes back after the next data refresh.</p>;
  return (
    <div className="pr-machine">
      <div className="pr-machine-panel">
        <div className="pr-controls">
          <span className="pr-kicker">{picked ? `${picked} result${picked > 1 ? "s" : ""} rigged` : "Pull a lever to rig a result"}</span>
          <button type="button" className="pr-btn" onClick={() => setPicks({})} disabled={!picked}>Reset the universe</button>
        </div>
        <div className="pr-week-tabs" role="group" aria-label="Week to rig">
          {weeks.map(w => {
            const n = model.remaining.filter(g => g.week === w && picks[g.matchup_id]).length;
            return <button key={w} type="button" aria-pressed={w === shownWeek} onClick={() => setShownWeek(w)}>Week {w}{n ? <small>· {n} rigged</small> : null}</button>;
          })}
        </div>
        {[shownWeek].map(w => (
          <fieldset key={w} className="pr-week-picks">
            <legend>Week {w} <small>not yet played</small></legend>
            {model.remaining.filter(g => g.week === w).map(g => {
              const p = picks[g.matchup_id] ?? null, h = g.home_owner_id!, a = g.away_owner_id!;
              return (
                <div key={g.matchup_id} className={`pr-lever ${p ? "is-rigged" : ""}`} role="radiogroup" aria-label={`Week ${w}: ${name(a)} at ${name(h)}`}>
                  <button type="button" role="radio" aria-checked={p === "AWAY"} onClick={() => set(g.matchup_id, p === "AWAY" ? null : "AWAY")}>{model.byId.get(a)?.tag}<small>{name(a)}</small></button>
                  <button type="button" role="radio" aria-checked={!p} className="pr-lever-mid" onClick={() => set(g.matchup_id, null)} title="Let the simulation decide">{p ? "PROJECTED" : "SIM"}</button>
                  <button type="button" role="radio" aria-checked={p === "HOME"} onClick={() => set(g.matchup_id, p === "HOME" ? null : "HOME")}>{model.byId.get(h)?.tag}<small>{name(h)}</small></button>
                </div>
              );
            })}
          </fieldset>
        ))}
      </div>

      <div className="pr-machine-out" aria-live="polite">
        <div className={`pr-readout ${picked ? "is-alt" : ""}`}>
          <p className="pr-kicker">{picked ? "Alternate universe · simulated, not real results" : "Baseline universe · nothing rigged"}</p>
          <ol className="pr-odds-list">
            {scenario.map((r, i) => {
              const base = baseline.get(r.ownerId)!, d = r.odds - base.odds, move = baseOrder.indexOf(r.ownerId) - i;
              const v = enumeration.verdicts[r.ownerId]?.playoff;
              return (
                <li key={r.ownerId} className={r.ownerId === teamId ? "is-focus" : ""}>
                  <button type="button" className="pr-odds-name" onClick={() => setTeamId(r.ownerId)} aria-pressed={r.ownerId === teamId}>
                    {move > 0 ? <span className="up" aria-label={`up ${move}`}>▲{move}</span> : move < 0 ? <span className="down" aria-label={`down ${-move}`}>▼{-move}</span> : <span className="flat" aria-hidden="true">·</span>}
                    {name(r.ownerId)}
                  </button>
                  <span className="pr-odds-bar" role="img" aria-label={`${name(r.ownerId)}: ${pct(r.odds)} (baseline ${pct(base.odds)})`}>
                    <span className="fill" style={{ width: `${r.odds * 100}%` }} />
                    <span className="tick" style={{ left: `${base.odds * 100}%` }} />
                  </span>
                  <span className="pr-odds-num">{pct(r.odds)} {Math.abs(d) >= 0.0005 ? <small className={d > 0 ? "up" : "down"}>{pp(d)}</small> : null}</span>
                  {v !== "alive" && picked && v !== model.current.verdicts[r.ownerId]?.playoff ? <span className={`pr-chip tone-${v}`}>{v === "clinched" ? "Clinches" : "Eliminated"}</span> : null}
                </li>
              );
            })}
          </ol>
          <p className="pr-note">Bar: odds in this universe. Tick: baseline. {SIMULATIONS.toLocaleString("en-US")} simulations, same random draws in both, so differences come from your picks. Rigged games use each team's expected score for the points tiebreaker.</p>
        </div>

        <div className="pr-needs">
          <label className="pr-kicker" htmlFor="pr-needs-team">What does this team need?</label>
          <select id="pr-needs-team" className="pr-select" value={teamId} onChange={e => setTeamId(e.target.value)}>
            {model.teams.map(t => <option key={t.ownerId} value={t.ownerId}>{t.name}</option>)}
          </select>
          <p className="pr-needs-head">{path.headline}</p>
          {path.lines.length ? <ul>{path.lines.map(l => <li key={l}>{l}</li>)}</ul> : null}
          {path.bye ? <p className="pr-note">{path.bye}</p> : null}
          <h4>Rooting guide</h4>
          {!done ? <p className="pr-note">Testing every remaining game both ways… {results.size}/{unpicked.length}</p> : null}
          {rooting.length ? (
            <ol className="pr-rooting">
              {rooting.map(r => {
                const fav = r.delta > 0 ? r.g.home_owner_id! : r.g.away_owner_id!, other = r.delta > 0 ? r.g.away_owner_id! : r.g.home_owner_id!;
                return <li key={r.g.matchup_id}>Week {r.g.week}: root for <b>{fav === teamId ? "yourself" : name(fav)}</b>{fav === teamId ? ` against ${name(other)}` : ` over ${name(other)}`} <small>{pct(Math.max(r.ifHome, r.ifAway))} vs {pct(Math.min(r.ifHome, r.ifAway))}</small></li>;
              })}
            </ol>
          ) : done ? <p className="pr-note">No remaining result moves this team's odds by more than 0.2 points.</p> : null}
        </div>
      </div>
    </div>
  );
}
