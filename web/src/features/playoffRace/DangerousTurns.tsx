import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { ScenarioRow } from "../../lib/playoffScenario";
import { Vehicle } from "./vehicles";
import { useConditionalOdds } from "./useConditional";
import { pct, winProbability, type RaceModel } from "./useRaceModel";

const pp = (n: number) => `${n > 0 ? "+" : n < 0 ? "−" : "±"}${Math.abs(n * 100).toFixed(1)}`;

export function DangerousTurns({ model, baseline }: { model: RaceModel; baseline: Map<string, ScenarioRow> }) {
  const weeks = useMemo(() => [...new Set(model.remaining.map(g => g.week))].sort((a, b) => a - b), [model]);
  const [week, setWeek] = useState(weeks[0] ?? 0);
  const [stake, setStake] = useState<"odds" | "bye">("odds");
  const stakeLabel = stake === "odds" ? "playoff odds" : "bye odds";
  const games = useMemo(() => model.remaining.filter(g => g.week === week), [model, week]);
  const ids = useMemo(() => games.map(g => g.matchup_id), [games]);
  const { results, done } = useConditionalOdds(model, ids, {});
  const name = (id: string) => model.byId.get(id)?.name ?? id;

  const turns = useMemo(() => games.map(g => {
    const c = results.get(g.matchup_id);
    if (!c) return null;
    const h = g.home_owner_id!, a = g.away_owner_id!;
    const homeSwing = (c.home.get(h)?.[stake] ?? 0) - (c.away.get(h)?.[stake] ?? 0);
    const awaySwing = (c.away.get(a)?.[stake] ?? 0) - (c.home.get(a)?.[stake] ?? 0);
    let bystander: { id: string; delta: number } | null = null;
    for (const t of model.teams) {
      if (t.ownerId === h || t.ownerId === a) continue;
      const d = (c.home.get(t.ownerId)?.[stake] ?? 0) - (c.away.get(t.ownerId)?.[stake] ?? 0);
      if (!bystander || Math.abs(d) > Math.abs(bystander.delta)) bystander = { id: t.ownerId, delta: d };
    }
    const pHome = winProbability(model.picture, h, a);
    return { g, c, h, a, homeSwing, awaySwing, leverage: Math.abs(homeSwing) + Math.abs(awaySwing), bystander, pHome };
  }).filter((x): x is NonNullable<typeof x> => !!x).sort((x, y) => y.leverage - x.leverage), [games, results, model, stake]);

  const summary = useMemo(() => {
    if (!done || !turns.length) return null;
    const top = turns[0];
    const stakes = turns.flatMap(t => [{ id: t.h, swing: t.homeSwing, t }, { id: t.a, swing: t.awaySwing, t }]).sort((x, y) => y.swing - x.swing)[0];
    // Underdog whose upset moves everyone else the most.
    let disruptor: { id: string; moved: number; t: (typeof turns)[number] } | null = null;
    for (const t of turns) {
      if (t.pHome == null) continue;
      const dog = t.pHome < 0.5 ? t.h : t.a, map = dog === t.h ? t.c.home : t.c.away;
      const moved = model.teams.filter(x => x.ownerId !== dog).reduce((s, x) => s + Math.abs((map.get(x.ownerId)?.[stake] ?? 0) - (baseline.get(x.ownerId)?.[stake] ?? 0)), 0);
      if (!disruptor || moved > disruptor.moved) disruptor = { id: dog, moved, t };
    }
    // Single result that most helps a team not playing in it.
    let gift: { id: string; gain: number; winner: string; loser: string } | null = null;
    for (const t of turns) for (const side of ["home", "away"] as const) {
      const map = t.c[side], winner = side === "home" ? t.h : t.a, loser = side === "home" ? t.a : t.h;
      for (const x of model.teams) {
        if (x.ownerId === t.h || x.ownerId === t.a) continue;
        const gain = (map.get(x.ownerId)?.[stake] ?? 0) - (baseline.get(x.ownerId)?.[stake] ?? 0);
        if (!gift || gain > gift.gain) gift = { id: x.ownerId, gain, winner, loser };
      }
    }
    return { top, stakes, disruptor, gift };
  }, [done, turns, model, baseline, stake]);

  if (!weeks.length) return <p className="pr-empty">No regular-season games left. Every turn has been taken.</p>;
  return (
    <div className="pr-turns">
      <div className="pr-controls">
        <span className="pr-kicker">Week</span>
        <div className="pr-seg" role="group" aria-label="Choose a week">
          {weeks.map(w => <button key={w} type="button" aria-pressed={w === week} onClick={() => setWeek(w)}>{w}</button>)}
        </div>
        {model.rules.byes ? (
          <div className="pr-seg pr-stake" role="group" aria-label="What's at stake">
            <button type="button" aria-pressed={stake === "odds"} onClick={() => setStake("odds")}>Playoff spot</button>
            <button type="button" aria-pressed={stake === "bye"} onClick={() => setStake("bye")}>First-round bye</button>
          </div>
        ) : null}
        <span className="pr-note" aria-live="polite">{done ? `Each game simulated both ways, ${(3000).toLocaleString("en-US")} times per result.` : `Running the numbers… ${results.size}/${ids.length}`}</span>
      </div>
      {summary ? (
        <dl className="pr-turn-summary">
          <div><dt>Biggest combined swing</dt><dd>{name(summary.top.a)} at {name(summary.top.h)}: {(summary.top.leverage * 100).toFixed(1)} points of {stakeLabel} between the two.</dd></div>
          <div><dt>Most to lose</dt><dd>{name(summary.stakes.id)}: {pct(summary.stakes.id === summary.stakes.t.h ? summary.stakes.t.c.home.get(summary.stakes.id)?.[stake] : summary.stakes.t.c.away.get(summary.stakes.id)?.[stake])} with a win, {pct(summary.stakes.id === summary.stakes.t.h ? summary.stakes.t.c.away.get(summary.stakes.id)?.[stake] : summary.stakes.t.c.home.get(summary.stakes.id)?.[stake])} with a loss.</dd></div>
          {summary.disruptor ? <div><dt>Underdog who could wreck it</dt><dd>{name(summary.disruptor.id)} ({pct(summary.disruptor.id === summary.disruptor.t.h ? summary.disruptor.t.pHome : 1 - (summary.disruptor.t.pHome ?? 0.5))} to win): an upset moves the rest of the league {(summary.disruptor.moved * 100).toFixed(1)} points in total.</dd></div> : null}
          {summary.gift && summary.gift.gain > 0.001 ? <div><dt>Best gift to a bystander</dt><dd>{name(summary.gift.winner)} beating {name(summary.gift.loser)} lifts {name(summary.gift.id)} {pp(summary.gift.gain)} points.</dd></div> : null}
        </dl>
      ) : null}
      <ol className="pr-turn-list">
        {turns.map((t, i) => (
          <li key={t.g.matchup_id} className="pr-turn">
            <svg viewBox="0 -20 360 175" className="pr-turn-art" aria-hidden="true">
              <path d="M0 130 Q180 30 360 130" fill="none" stroke="#1a1a1a" strokeWidth="62" />
              <path d="M0 130 Q180 30 360 130" fill="none" stroke="#3a3330" strokeWidth="54" />
              <path d="M0 130 Q180 30 360 130" fill="none" stroke="#f6efdf" strokeWidth="3" strokeDasharray="14 12" />
              <g transform="translate(96 112) rotate(-24) scale(.9)"><Vehicle ownerId={t.a} /></g>
              <g transform="translate(264 112) rotate(24) scale(-.9 .9)"><Vehicle ownerId={t.h} /></g>
              <g transform="translate(180 14)">
                <path d="M-26 0 L0 -26 L26 0 L0 26 Z" fill="#f0b423" stroke="#1a1a1a" strokeWidth="3" />
                <text y="7" textAnchor="middle" className="pr-sign">{i + 1}</text>
              </g>
              {t.leverage >= 0.5 ? <text x="180" y="146" textAnchor="middle" className="pr-sign pr-sign-red pr-sign-small">DEAD MAN'S CURVE</text> : null}
            </svg>
            <div className="pr-turn-body">
              <h4>Turn {i + 1}: {name(t.a)} at {name(t.h)}</h4>
              <p className="pr-note">Combined swing {(t.leverage * 100).toFixed(1)} points{t.pHome != null ? ` · Model: ${name(t.h)} ${pct(t.pHome, 0)}, ${name(t.a)} ${pct(1 - t.pHome, 0)}` : ""}</p>
              <table className="pr-mini">
                <thead><tr><th scope="col">{stake === "odds" ? "Playoff odds" : "Bye odds"}</th><th scope="col">Now</th><th scope="col">If {model.byId.get(t.h)?.tag} wins</th><th scope="col">If {model.byId.get(t.a)?.tag} wins</th></tr></thead>
                <tbody>
                  {[t.h, t.a, ...(t.bystander && Math.abs(t.bystander.delta) >= 0.005 ? [t.bystander.id] : [])].map(id => (
                    <tr key={id} className={id === t.bystander?.id && id !== t.h && id !== t.a ? "is-bystander" : ""}>
                      <th scope="row">{name(id)}{id === t.bystander?.id && id !== t.h && id !== t.a ? <small> (bystander)</small> : null}</th>
                      <td>{pct(baseline.get(id)?.[stake])}</td>
                      <td>{pct(t.c.home.get(id)?.[stake])}</td>
                      <td>{pct(t.c.away.get(id)?.[stake])}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <Link className="pr-link" to={`/seasons/${model.season}/weeks/${t.g.week}`}>Week {t.g.week} matchups →</Link>
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
