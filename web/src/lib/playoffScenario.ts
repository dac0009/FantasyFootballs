import type { Matchup, PlayoffPicture, StandingsRow } from "./types";

export type Picks = Record<string, "HOME" | "AWAY">;
export interface ScenarioRow { ownerId: string; name: string; odds: number; wins: number; seeds: number[]; bye: number }

/**
 * League seeding rules. Without these the simulator ranks by wins, then
 * points for, which is what the Playoff Explorer has always shown.
 *
 * With them it follows the rules ESPN applies to this league (verified
 * against ESPN's own 2026 seeds): division winners take the top seeds, then
 * everyone else by record; ties go to head-to-head record among the tied
 * teams, then division record (same-division ties), then points for.
 */
export interface SeedRules {
  /** owner_id -> division number. Null or empty means no divisions. */
  divisions?: Record<string, number> | null;
  /** Break ties on head-to-head record among the tied teams before points. */
  headToHead?: boolean;
  /** Completed regular-season games, the starting head-to-head ledger. */
  completed?: Matchup[];
  /** First-round byes (the top N seeds). Defaults to picture.byes, or 0. */
  byes?: number;
}

/** Head-to-head ledger: wins[a*n+b] = a's wins over b; games likewise. */
export interface H2HLedger { n: number; wins: Float64Array; games: Float64Array }

/**
 * Order team indices by the league's rules. `wins` already counts ties as
 * half a win. Ties on wins go to head-to-head percentage against the other
 * tied teams (if enabled and any were played), then division record when all
 * the tied teams share a division, then points for, then owner id so the
 * order is always deterministic.
 */
export function orderGroup(indices: number[], wins: ArrayLike<number>, pf: ArrayLike<number>,
  ids: string[], h2h: H2HLedger | null, division: (number | null)[] | null = null): number[] {
  const sorted = [...indices].sort((a, b) => wins[b] - wins[a]);
  const out: number[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i + 1;
    while (j < sorted.length && wins[sorted[j]] === wins[sorted[i]]) j++;
    const group = sorted.slice(i, j);
    if (group.length === 1) out.push(group[0]);
    else {
      const pct = new Map<number, number>();
      for (const a of group) {
        let w = 0, g = 0;
        if (h2h) for (const b of group) if (b !== a) { w += h2h.wins[a * h2h.n + b]; g += h2h.games[a * h2h.n + b]; }
        pct.set(a, g ? w / g : 0.5);
      }
      // Next, when every tied team is in the same division: record against
      // the division (ESPN seeded 2026's 6-6 Mothman over 6-6 Yes Chef this way
      // after they split their two meetings).
      const divPct = new Map<number, number>();
      const sameDivision = !!division && !!h2h && group.every(i => division[i] != null && division[i] === division[group[0]]);
      for (const a of group) {
        let w = 0, g = 0;
        if (sameDivision) for (let b = 0; b < ids.length; b++) if (b !== a && division![b] === division![a]) {
          w += h2h!.wins[a * h2h!.n + b]; g += h2h!.games[a * h2h!.n + b];
        }
        divPct.set(a, g ? w / g : 0.5);
      }
      group.sort((a, b) => pct.get(b)! - pct.get(a)! || divPct.get(b)! - divPct.get(a)! || pf[b] - pf[a] || ids[a].localeCompare(ids[b]));
      out.push(...group);
    }
    i = j;
  }
  return out;
}

/** Full seed order (best first) under the given rules. */
export function seedOrderIdx(wins: ArrayLike<number>, pf: ArrayLike<number>, ids: string[],
  division: (number | null)[] | null, h2h: H2HLedger | null): number[] {
  const all = ids.map((_, i) => i);
  if (!division || division.every(d => d == null)) return orderGroup(all, wins, pf, ids, h2h);
  const og = (members: number[]) => orderGroup(members, wins, pf, ids, h2h, division);
  const groups = new Map<number, number[]>();
  all.forEach(i => { const d = division[i]; if (d != null) groups.set(d, [...(groups.get(d) ?? []), i]); });
  const winners = [...groups.values()].map(members => og(members)[0]);
  const rest = all.filter(i => !winners.includes(i));
  return [...og(winners), ...og(rest)];
}

export function ledgerFrom(ids: string[], games: Matchup[]): H2HLedger {
  const n = ids.length, index = new Map(ids.map((id, i) => [id, i]));
  const ledger = { n, wins: new Float64Array(n * n), games: new Float64Array(n * n) };
  for (const g of games) {
    const h = index.get(g.home_owner_id ?? ""), a = index.get(g.away_owner_id ?? "");
    if (h == null || a == null || !g.completed || g.is_bye) continue;
    ledger.games[h * n + a]++; ledger.games[a * n + h]++;
    if (g.winner === "HOME") ledger.wins[h * n + a]++;
    else if (g.winner === "AWAY") ledger.wins[a * n + h]++;
    else { ledger.wins[h * n + a] += 0.5; ledger.wins[a * n + h] += 0.5; }
  }
  return ledger;
}

/** Seeded, paired draws keep comparisons stable when one pick changes. */
export function simulateScenario(standings: StandingsRow[], games: Matchup[], picture: PlayoffPicture,
  picks: Picks, iterations = 3000, rules?: SeedRules): ScenarioRow[] {
  if (iterations < 1) throw new Error("At least one simulation is required");
  let seed = 24681357;
  const random = () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return (seed + 1) / 4294967297; };
  const normal = () => Math.sqrt(-2 * Math.log(random())) * Math.cos(2 * Math.PI * random());
  const ids = new Map(standings.map((row, i) => [row.owner_id, i]));
  const models = new Map(picture.teams.map(team => [team.owner_id, team.model]));
  const schedule = games.filter(g => !g.completed && !g.is_bye && g.game_type === "regular" &&
    g.season === picture.season && ids.has(g.home_owner_id ?? "") && ids.has(g.away_owner_id ?? ""));
  const byes = rules?.byes ?? picture.byes ?? 0;
  const results = standings.map(row => ({ ownerId: row.owner_id, name: row.team_name ?? row.owner_id,
    odds: 0, wins: 0, seeds: Array(standings.length).fill(0) as number[], bye: 0 }));
  // League rules (optional). Without them the ranking below is exactly the
  // original wins-then-points order, so the Playoff Explorer is unchanged.
  const idList = standings.map(row => row.owner_id);
  const division = rules?.divisions && Object.keys(rules.divisions).length
    ? idList.map(id => rules.divisions![id] ?? null) : null;
  const baseLedger = rules?.headToHead ? ledgerFrom(idList, (rules.completed ?? []).filter(g =>
    g.season === picture.season && g.game_type === "regular")) : null;
  for (let run = 0; run < iterations; run++) {
    const wins = standings.map(row => row.wins + row.ties * 0.5);
    const pf = standings.map(row => row.points_for ?? 0);
    const ledger = baseLedger ? { n: baseLedger.n, wins: baseLedger.wins.slice(), games: baseLedger.games.slice() } : null;
    for (const game of schedule) {
      const h = ids.get(game.home_owner_id!)!, a = ids.get(game.away_owner_id!)!;
      const hm = models.get(game.home_owner_id!)!, am = models.get(game.away_owner_id!)!;
      if (!hm || !am) throw new Error("Scoring model missing for a scheduled owner");
      const hs = hm.mean + hm.sd * normal(), as = am.mean + am.sd * normal();
      const forced = picks[game.matchup_id];
      // A picked winner changes the result; expected scores stand in for unknown PF.
      pf[h] += forced ? hm.mean : hs; pf[a] += forced ? am.mean : as;
      let hw = 0;
      if (forced === "HOME" || (!forced && hs > as)) { wins[h]++; hw = 1; }
      else if (forced === "AWAY" || (!forced && as > hs)) wins[a]++;
      else { wins[h] += 0.5; wins[a] += 0.5; hw = 0.5; }
      if (ledger) {
        const n = ledger.n;
        ledger.games[h * n + a]++; ledger.games[a * n + h]++;
        ledger.wins[h * n + a] += hw; ledger.wins[a * n + h] += 1 - hw;
      }
    }
    const order = rules
      ? seedOrderIdx(wins, pf, idList, division, ledger)
      : standings.map((_, i) => i).sort((a, b) => wins[b] - wins[a] || pf[b] - pf[a] ||
        standings[a].owner_id.localeCompare(standings[b].owner_id));
    order.forEach((i, rank) => {
      if (rank < picture.playoff_teams) results[i].odds++;
      if (rank < byes) results[i].bye++;
      results[i].wins += wins[i]; results[i].seeds[rank]++;
    });
  }
  return results.map(row => ({ ...row, odds: row.odds / iterations, wins: row.wins / iterations,
    seeds: row.seeds.map(n => n / iterations), bye: row.bye / iterations })).sort((a,b) => b.odds-a.odds || b.wins-a.wins);
}
