/**
 * The Race to the Playoffs: every number the race page shows that is not
 * already in a published data file is worked out here, from the published
 * schedule and results only. Nothing here talks to ESPN and nothing here
 * estimates; probabilities come from the shared simulator in
 * lib/playoffScenario.ts.
 *
 * Three kinds of output, kept deliberately separate:
 *  - Standings: who leads after any week, under the league's seeding rules.
 *  - Verdicts: mathematically certain clinches and eliminations. A verdict is
 *    only "clinched" or "eliminated" when no remaining combination of
 *    results can change it, with every tiebreak assumed to go against
 *    (for clinches) or in favour of (for eliminations) the team in question.
 *  - Notes: factual events (high scores, upsets, lead changes) that the page
 *    dresses up with jokes. Jokes never live in this file.
 */
import type { Matchup } from "../../lib/types";
import { ledgerFrom, orderGroup, seedOrderIdx, type H2HLedger, type Picks } from "../../lib/playoffScenario";

export interface RaceRules {
  playoffTeams: number;
  byes: number;
  /** owner_id -> division index, or null when the league has no divisions. */
  divisions: Record<string, number> | null;
  headToHead: boolean;
  regularSeasonWeeks: number;
}

export interface TeamIdentity { ownerId: string; teamName: string }

export interface TeamLine {
  ownerId: string;
  teamName: string;
  division: number | null;
  wins: number;      // ties count as half
  losses: number;
  ties: number;
  games: number;
  pf: number;
  pa: number;
  streak: string | null;
  /** Result and score in the week the table was taken at, if they played. */
  lastResult: "W" | "L" | "T" | null;
  lastScore: number | null;
  lastOpponent: string | null;
}

export interface RankedLine extends TeamLine {
  seed: number;              // 1-based, under the league rules
  divisionLeader: boolean;
  /** Why this team sits above the next team when they have the same record. */
  tiebreakOverNext: "head-to-head" | "division-record" | "points" | "division" | null;
  gamesBack: number;         // behind the 6th-place (last playoff) team; negative = ahead
}

export type Certainty = "clinched" | "eliminated" | "alive";
export interface Verdict { playoff: Certainty; bye: Certainty }
export type VerdictMethod = "final" | "exact" | "bound";

/* ------------------------------------------------------------------------ */
/* Rules and divisions                                                       */
/* ------------------------------------------------------------------------ */

/**
 * ESPN's published files don't carry division ids, but the schedule gives
 * them away: in this league division rivals meet twice and nobody else
 * does. Divisions are accepted only when the teams who meet twice split into
 * equal-sized groups of at least three in which *every* pair meets twice.
 * Anything less tidy returns null and the race falls back to no divisions.
 */
export function inferDivisions(games: Matchup[], season: number): Record<string, number> | null {
  const regular = games.filter(g => g.season === season && g.game_type === "regular" && !g.is_bye &&
    g.home_owner_id && g.away_owner_id);
  const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const meetings = new Map<string, number>();
  const owners = new Set<string>();
  for (const g of regular) {
    owners.add(g.home_owner_id!); owners.add(g.away_owner_id!);
    const k = key(g.home_owner_id!, g.away_owner_id!);
    meetings.set(k, (meetings.get(k) ?? 0) + 1);
  }
  const adjacency = new Map<string, Set<string>>([...owners].map(o => [o, new Set<string>()]));
  for (const [k, n] of meetings) if (n >= 2) { const [a, b] = k.split("|"); adjacency.get(a)!.add(b); adjacency.get(b)!.add(a); }
  const seen = new Set<string>(), groups: string[][] = [];
  for (const o of [...owners].sort()) {
    if (seen.has(o)) continue;
    const stack = [o], group: string[] = [];
    while (stack.length) { const x = stack.pop()!; if (seen.has(x)) continue; seen.add(x); group.push(x); stack.push(...adjacency.get(x)!); }
    groups.push(group.sort());
  }
  if (groups.length < 2 || new Set(groups.map(g => g.length)).size !== 1 || groups[0].length < 3) return null;
  for (const group of groups) for (let i = 0; i < group.length; i++) for (let j = i + 1; j < group.length; j++)
    if ((meetings.get(key(group[i], group[j])) ?? 0) < 2) return null;
  // Stable division numbers: ordered by each group's alphabetically first owner.
  const out: Record<string, number> = {};
  groups.sort((a, b) => a[0].localeCompare(b[0])).forEach((g, i) => g.forEach(o => { out[o] = i; }));
  return out;
}

/* ------------------------------------------------------------------------ */
/* Standings at any week                                                     */
/* ------------------------------------------------------------------------ */

export function regularGames(games: Matchup[], season: number, rules: RaceRules): Matchup[] {
  return games.filter(g => g.season === season && g.game_type === "regular" && !g.is_bye &&
    g.home_owner_id && g.away_owner_id && g.week <= rules.regularSeasonWeeks);
}

/** The table after `week` (0 = before kickoff), counting only completed games. */
export function tableThrough(games: Matchup[], teams: TeamIdentity[], week: number, rules: RaceRules): TeamLine[] {
  const lines = new Map<string, TeamLine>(teams.map(t => [t.ownerId, {
    ownerId: t.ownerId, teamName: t.teamName, division: rules.divisions?.[t.ownerId] ?? null,
    wins: 0, losses: 0, ties: 0, games: 0, pf: 0, pa: 0, streak: null,
    lastResult: null, lastScore: null, lastOpponent: null,
  }]));
  const results = new Map<string, ("W" | "L" | "T")[]>(teams.map(t => [t.ownerId, []]));
  const played = games.filter(g => g.completed && g.week <= week).sort((a, b) => a.week - b.week);
  for (const g of played) {
    const sides: [string, string, number, number, "W" | "L" | "T"][] = [
      [g.home_owner_id!, g.away_owner_id!, g.home_score ?? 0, g.away_score ?? 0, g.winner === "HOME" ? "W" : g.winner === "AWAY" ? "L" : "T"],
      [g.away_owner_id!, g.home_owner_id!, g.away_score ?? 0, g.home_score ?? 0, g.winner === "AWAY" ? "W" : g.winner === "HOME" ? "L" : "T"],
    ];
    for (const [me, them, mine, theirs, result] of sides) {
      const line = lines.get(me);
      if (!line) continue;
      line.games++; line.pf += mine; line.pa += theirs;
      if (result === "W") line.wins++; else if (result === "L") line.losses++; else { line.ties++; line.wins += 0.5; }
      results.get(me)!.push(result);
      if (g.week === week) { line.lastResult = result; line.lastScore = mine; line.lastOpponent = them; }
    }
  }
  for (const [owner, list] of results) {
    const line = lines.get(owner)!;
    line.pf = round2(line.pf); line.pa = round2(line.pa);
    if (!list.length) continue;
    const last = list[list.length - 1];
    let n = 0; for (let i = list.length - 1; i >= 0 && list[i] === last; i--) n++;
    line.streak = `${last}${n}`;
  }
  return [...lines.values()];
}

/** Seed the table with the league rules and annotate the tiebreaks used. */
export function rankTable(lines: TeamLine[], games: Matchup[], week: number, rules: RaceRules): RankedLine[] {
  const ids = lines.map(l => l.ownerId);
  const ledger = rules.headToHead ? ledgerFrom(ids, games.filter(g => g.completed && g.week <= week)) : null;
  const wins = lines.map(l => l.wins), pf = lines.map(l => l.pf);
  const division = rules.divisions ? lines.map(l => l.division) : null;
  const order = seedOrderIdx(wins, pf, ids, division, ledger);
  const leaders = new Set<number>();
  if (division) {
    const groups = new Map<number, number[]>();
    lines.forEach((l, i) => { if (l.division != null) groups.set(l.division, [...(groups.get(l.division) ?? []), i]); });
    for (const members of groups.values()) leaders.add(orderGroup(members, wins, pf, ids, ledger, division)[0]);
  }
  const cutIdx = order[Math.min(rules.playoffTeams, order.length) - 1];
  const ranked = order.map((i, k): RankedLine => ({
    ...lines[i], seed: k + 1, divisionLeader: leaders.has(i), tiebreakOverNext: null,
    gamesBack: round2(lines[cutIdx].wins - lines[i].wins),
  }));
  for (let k = 0; k + 1 < ranked.length; k++) {
    const a = ranked[k], b = ranked[k + 1];
    if (a.divisionLeader && !b.divisionLeader && a.wins <= b.wins) a.tiebreakOverNext = "division";
    else if (a.wins === b.wins)
      a.tiebreakOverNext = ledger && h2hEdge(ledger, ids.indexOf(a.ownerId), ids.indexOf(b.ownerId)) ? "head-to-head"
      : ledger && a.division != null && a.division === b.division && divisionEdge(ledger, lines, ids.indexOf(a.ownerId), ids.indexOf(b.ownerId)) ? "division-record" : "points";
  }
  return ranked;
}

function divisionEdge(ledger: H2HLedger, lines: TeamLine[], a: number, b: number): boolean {
  const pctOf = (t: number) => {
    let w = 0, g = 0;
    lines.forEach((l, u) => { if (u !== t && l.division === lines[t].division) { w += ledger.wins[t * ledger.n + u]; g += ledger.games[t * ledger.n + u]; } });
    return g ? w / g : 0.5;
  };
  return pctOf(a) !== pctOf(b);
}

function h2hEdge(ledger: H2HLedger, a: number, b: number): boolean {
  const g = ledger.games[a * ledger.n + b];
  return g > 0 && ledger.wins[a * ledger.n + b] * 2 !== g;
}

/* ------------------------------------------------------------------------ */
/* Mathematical certainty                                                    */
/* ------------------------------------------------------------------------ */

/** Above this many undecided games exact enumeration is skipped (2^20 ≈ 1M). */
export const MAX_EXACT_GAMES = 20;

interface Frame {
  ids: string[];
  base: Float64Array;          // current wins (ties = 0.5)
  div: Int32Array;             // division index or -1
  divCount: number;
  games: { id: string; home: number; away: number; week: number }[];
}

function frame(lines: TeamLine[], remaining: Matchup[], rules: RaceRules): Frame {
  const ids = lines.map(l => l.ownerId), index = new Map(ids.map((id, i) => [id, i]));
  const divs = rules.divisions ? lines.map(l => l.division ?? -1) : lines.map(() => -1);
  return {
    ids, base: Float64Array.from(lines.map(l => l.wins)), div: Int32Array.from(divs),
    divCount: rules.divisions ? new Set(divs.filter(d => d >= 0)).size : 0,
    games: remaining.filter(g => index.has(g.home_owner_id ?? "") && index.has(g.away_owner_id ?? ""))
      .map(g => ({ id: g.matchup_id, home: index.get(g.home_owner_id!)!, away: index.get(g.away_owner_id!)!, week: g.week })),
  };
}

const divisionRule = (f: Frame, rules: RaceRules) => f.divCount > 0 && f.divCount <= rules.playoffTeams;
const byeByDivision = (f: Frame, rules: RaceRules) => divisionRule(f, rules) && rules.byes === f.divCount;

/*
 * Counting rule used by the enumeration below. For one finished set of win
 * totals, a team that does not win its division is seeded behind every team
 * with at least as many wins (worst case: every tie goes against it) or more
 * wins (best case: every tie goes its way), plus one for each other division
 * in which nobody reaches that mark, because that division's winner is
 * seeded ahead regardless. Winning the division is a playoff spot (and, when
 * byes equal divisions, a bye).
 */

export interface PathGame {
  matchupId: string; week: number; home: string; away: string;
  /** For each result (0 = home wins, 1 = away wins): can the team still make it / is it guaranteed? */
  possible: [boolean, boolean];
  guaranteed: [boolean, boolean];
  possibleBye: [boolean, boolean];
  guaranteedBye: [boolean, boolean];
}

export interface Enumeration {
  method: VerdictMethod;
  outcomes: number;
  verdicts: Record<string, Verdict>;
  /** Per team, per undecided game: what each result does to the team's chances of certainty. */
  paths: Record<string, PathGame[]> | null;
  /** True when every win total was whole (no tied games), the case the proof covers. */
  wholeWins: boolean;
}

/**
 * Exact clinch/elimination by enumerating every win/loss combination of the
 * undecided games (forced picks are held fixed). Future points are unknown,
 * so ties on wins are treated as going against the team for a clinch and in
 * its favour for an elimination; head-to-head is ignored for the same
 * reason. That can only make verdicts later, never wrong.
 *
 * Tied games are not enumerated. When every team's current win total is
 * whole, a tied game can never decide a verdict (any tied outcome is
 * dominated by a win/loss outcome — see docs in METHODOLOGY), so this is
 * exact; otherwise the page shows the cruder `boundVerdicts` instead.
 */
export function enumerateVerdicts(lines: TeamLine[], remaining: Matchup[], rules: RaceRules,
  picks: Picks = {}): Enumeration {
  const f = frame(lines, remaining, rules);
  const wholeWins = [...f.base].every(x => Number.isInteger(x));
  const free = f.games.filter(g => !picks[g.id]);
  const n = f.ids.length;
  if (!f.games.length) return { method: "final", outcomes: 1, verdicts: finalVerdicts(lines, rules), paths: null, wholeWins };
  if (free.length > MAX_EXACT_GAMES || !wholeWins)
    return { method: "bound", outcomes: 0, verdicts: boundVerdicts(lines, remaining, rules, picks), paths: null, wholeWins };

  const w = Int32Array.from(f.base);
  for (const g of f.games) { const p = picks[g.id]; if (p === "HOME") w[g.home]++; else if (p === "AWAY") w[g.away]++; }
  // Start with every free game won by the home side, then walk a Gray code so
  // each step flips exactly one result. `s` holds the results as bits
  // (1 = away side won game k).
  for (const g of free) w[g.home]++;
  const m = free.length, total = 2 ** m, full = total - 1;
  const size = Math.max(...w) + free.length + 3, D = Math.max(1, f.divCount);
  const useDiv = divisionRule(f, rules), byDiv = byeByDivision(f, rules), P = rules.playoffTeams;
  // Win-total histograms (league-wide and per division), turned into
  // "how many teams have at least v wins" once per outcome.
  const cnt = new Int32Array(size), dcnt = new Int32Array(D * size), suf = new Int32Array(size + 1), dsuf = new Int32Array(D * (size + 1));
  const move = (t: number, delta: number) => {
    cnt[w[t]]--; if (f.div[t] >= 0) dcnt[f.div[t] * size + w[t]]--;
    w[t] += delta;
    cnt[w[t]]++; if (f.div[t] >= 0) dcnt[f.div[t] * size + w[t]]++;
  };
  for (let t = 0; t < n; t++) { cnt[w[t]]++; if (f.div[t] >= 0) dcnt[f.div[t] * size + w[t]]++; }
  // Per team, OR of the result bits (and of their complements) over outcomes
  // where a flag held / failed. Bit k of okOn[t] set = some outcome with game
  // k won by the away side lets t in (best case), and so on.
  const anyIn = new Uint8Array(n), allIn = new Uint8Array(n).fill(1), anyBye = new Uint8Array(n), allBye = new Uint8Array(n).fill(1);
  const inOn = new Int32Array(n), inOff = new Int32Array(n), outOn = new Int32Array(n), outOff = new Int32Array(n);
  const byeOn = new Int32Array(n), byeOff = new Int32Array(n), noByeOn = new Int32Array(n), noByeOff = new Int32Array(n);
  let s = 0;
  for (let i = 0; i < total; i++) {
    if (i > 0) {
      const bit = 31 - Math.clz32(i & -i), g = free[bit];
      if (s & (1 << bit)) { move(g.away, -1); move(g.home, 1); } else { move(g.home, -1); move(g.away, 1); }
      s ^= 1 << bit;
    }
    suf[size] = 0; for (let v = size - 1; v >= 0; v--) suf[v] = suf[v + 1] + cnt[v];
    if (useDiv) for (let d = 0; d < f.divCount; d++) {
      const o = d * (size + 1), c = d * size; dsuf[o + size] = 0;
      for (let v = size - 1; v >= 0; v--) dsuf[o + v] = dsuf[o + v + 1] + dcnt[c + v];
    }
    const ns = ~s & full;
    for (let t = 0; t < n; t++) {
      const wt = w[t], ge = suf[wt] - 1, gt = suf[wt + 1];
      let worstIn: boolean, bestIn: boolean, worstBye: boolean, bestBye: boolean;
      if (useDiv && f.div[t] >= 0) {
        const own = f.div[t] * (size + 1), mateGe = dsuf[own + wt] - 1, mateGt = dsuf[own + wt + 1];
        let emptyGe = 0, emptyGt = 0;
        for (let d = 0; d < f.divCount; d++) if (d !== f.div[t]) {
          const o = d * (size + 1); if (!dsuf[o + wt]) emptyGe++; if (!dsuf[o + wt + 1]) emptyGt++;
        }
        worstIn = mateGe === 0 || ge + emptyGe < P; bestIn = mateGt === 0 || gt + emptyGt < P;
        if (byDiv) { worstBye = mateGe === 0; bestBye = mateGt === 0; } else { worstBye = false; bestBye = true; }
      } else {
        worstIn = ge < P; bestIn = gt < P; worstBye = ge < rules.byes; bestBye = gt < rules.byes;
      }
      if (bestIn) { anyIn[t] = 1; inOn[t] |= s; inOff[t] |= ns; }
      if (!worstIn) { allIn[t] = 0; outOn[t] |= s; outOff[t] |= ns; }
      if (bestBye) { anyBye[t] = 1; byeOn[t] |= s; byeOff[t] |= ns; }
      if (!worstBye) { allBye[t] = 0; noByeOn[t] |= s; noByeOff[t] |= ns; }
    }
  }
  const verdicts: Record<string, Verdict> = {}, paths: Record<string, PathGame[]> = {};
  const has = (mask: number, k: number) => (mask >>> k & 1) === 1;
  for (let t = 0; t < n; t++) {
    verdicts[f.ids[t]] = {
      playoff: allIn[t] ? "clinched" : anyIn[t] ? "alive" : "eliminated",
      bye: allBye[t] ? "clinched" : anyBye[t] ? "alive" : "eliminated",
    };
    paths[f.ids[t]] = free.map((g, k) => ({
      matchupId: g.id, week: g.week, home: f.ids[g.home], away: f.ids[g.away],
      possible: [has(inOff[t], k), has(inOn[t], k)],
      guaranteed: [!has(outOff[t], k), !has(outOn[t], k)],
      possibleBye: [has(byeOff[t], k), has(byeOn[t], k)],
      guaranteedBye: [!has(noByeOff[t], k), !has(noByeOn[t], k)],
    }));
  }
  return { method: "exact", outcomes: total, verdicts, paths, wholeWins };
}

/**
 * A quick, always-safe check for when there are too many games left to
 * enumerate: compare each team's best possible finish with everyone's
 * current total (elimination) and its current total with everyone's best
 * possible finish (clinch). Sound but not complete — it can say "alive"
 * about a team that is in fact already done.
 */
export function boundVerdicts(lines: TeamLine[], remaining: Matchup[], rules: RaceRules, picks: Picks = {}): Record<string, Verdict> {
  const f = frame(lines, remaining, rules);
  const n = f.ids.length, cur = Float64Array.from(f.base);
  for (const g of f.games) { const p = picks[g.id]; if (p === "HOME") cur[g.home]++; else if (p === "AWAY") cur[g.away]++; }
  const max = Float64Array.from(cur);
  for (const g of f.games) if (!picks[g.id]) { max[g.home]++; max[g.away]++; }
  const useDiv = divisionRule(f, rules);
  const out: Record<string, Verdict> = {};
  for (let t = 0; t < n; t++) {
    // Clinch: count teams that could possibly reach t's current total.
    // Elimination: count teams already beyond t's best possible total.
    let canCatch = 0, beyond = 0, mateCatch = 0, mateBeyond = 0;
    const divCatch = new Int32Array(Math.max(1, f.divCount)), divBeyond = new Int32Array(Math.max(1, f.divCount));
    for (let u = 0; u < n; u++) {
      if (u === t) continue;
      const c = max[u] >= cur[t], b = cur[u] > max[t];
      if (c) canCatch++; if (b) beyond++;
      if (useDiv && f.div[u] >= 0) {
        if (c) divCatch[f.div[u]]++; if (b) divBeyond[f.div[u]]++;
        if (f.div[u] === f.div[t]) { if (c) mateCatch++; if (b) mateBeyond++; }
      }
    }
    let clinched: boolean, eliminated: boolean, byeIn: boolean, byeOut: boolean;
    if (useDiv && f.div[t] >= 0) {
      // Each other division puts max(1, its contenders) ahead of a non-winner.
      let aheadHigh = mateCatch, aheadLow = mateBeyond;
      for (let d = 0; d < f.divCount; d++) if (d !== f.div[t]) { aheadHigh += Math.max(1, divCatch[d]); aheadLow += Math.max(1, divBeyond[d]); }
      clinched = mateCatch === 0 || aheadHigh < rules.playoffTeams;
      eliminated = mateBeyond > 0 && aheadLow >= rules.playoffTeams;
      byeIn = byeByDivision(f, rules) && mateCatch === 0;
      byeOut = byeByDivision(f, rules) ? mateBeyond > 0 : eliminated;
    } else {
      clinched = canCatch < rules.playoffTeams; eliminated = beyond >= rules.playoffTeams;
      byeIn = canCatch < rules.byes; byeOut = beyond >= rules.byes;
    }
    out[f.ids[t]] = {
      playoff: clinched ? "clinched" : eliminated ? "eliminated" : "alive",
      bye: byeIn ? "clinched" : byeOut || eliminated ? "eliminated" : "alive",
    };
  }
  return out;
}

/** No games left: the seeds are the seeds. */
function finalVerdicts(lines: TeamLine[], rules: RaceRules): Record<string, Verdict> {
  // rankTable needs games only for head-to-head; callers pass ranked lines
  // in seed order when the season is over, so order is enough here.
  const out: Record<string, Verdict> = {};
  const ordered = "seed" in (lines[0] ?? {}) ? [...(lines as RankedLine[])].sort((a, b) => a.seed - b.seed) : lines;
  ordered.forEach((l, k) => {
    out[l.ownerId] = {
      playoff: k < rules.playoffTeams ? "clinched" : "eliminated",
      bye: k < rules.byes ? "clinched" : "eliminated",
    };
  });
  return out;
}

/* ------------------------------------------------------------------------ */
/* Week-by-week replay                                                       */
/* ------------------------------------------------------------------------ */

export interface Snapshot {
  week: number;
  table: RankedLine[];
  verdicts: Record<string, Verdict>;
  method: VerdictMethod;
  remainingGames: number;
}

export function buildSnapshots(games: Matchup[], teams: TeamIdentity[], rules: RaceRules,
  latestWeek: number): Snapshot[] {
  const snaps: Snapshot[] = [];
  for (let week = 0; week <= latestWeek; week++) {
    const lines = tableThrough(games, teams, week, rules);
    const table = rankTable(lines, games, week, rules);
    const remaining = games.filter(g => g.week > week);
    const e = remaining.length ? enumerateVerdicts(table, remaining, rules) : null;
    snaps.push({
      week, table,
      verdicts: e ? e.verdicts : finalVerdicts(table, rules),
      method: e ? e.method : "final",
      remainingGames: remaining.length,
    });
  }
  return snaps;
}

/* ------------------------------------------------------------------------ */
/* Notable moments                                                           */
/* ------------------------------------------------------------------------ */

export type EventKind = "season-high" | "week-high" | "blowout" | "nail-biter" | "upset" | "bad-beat"
  | "lucky-win" | "new-leader" | "into-playoffs" | "out-of-playoffs" | "clinched" | "eliminated" | "bye-clinched";

export interface RaceEvent {
  week: number;
  kind: EventKind;
  owners: string[];
  matchupId: string | null;
  /** Plain fact, safe to show as-is. */
  fact: string;
  /** Notability, used to pick the headline moments for the timeline (higher = bigger). */
  weight: number;
}

const fmt = (n: number) => n.toFixed(2).replace(/\.?0+$/, "");

export function buildEvents(games: Matchup[], snaps: Snapshot[], rules: RaceRules): RaceEvent[] {
  const events: RaceEvent[] = [];
  const name = (s: Snapshot, id: string) => s.table.find(r => r.ownerId === id)?.teamName ?? id;
  let seasonHigh = -Infinity, biggestMargin = -Infinity;
  for (let k = 1; k < snaps.length; k++) {
    const s = snaps[k], prev = snaps[k - 1], week = s.week;
    const wk = games.filter(g => g.week === week && g.completed);
    if (!wk.length) continue;
    const scores = wk.flatMap(g => [
      { id: g.home_owner_id!, opp: g.away_owner_id!, pts: g.home_score ?? 0, opp_pts: g.away_score ?? 0, g, won: g.winner === "HOME" },
      { id: g.away_owner_id!, opp: g.home_owner_id!, pts: g.away_score ?? 0, opp_pts: g.home_score ?? 0, g, won: g.winner === "AWAY" },
    ]).sort((a, b) => b.pts - a.pts);
    const median = (scores[Math.floor((scores.length - 1) / 2)].pts + scores[Math.ceil((scores.length - 1) / 2)].pts) / 2;
    const top = scores[0];
    if (top.pts > seasonHigh) {
      seasonHigh = top.pts;
      events.push({ week, kind: "season-high", owners: [top.id], matchupId: top.g.matchup_id, weight: week === 1 ? 2 : 5,
        fact: `${name(s, top.id)} scored ${fmt(top.pts)}, the highest score of the season so far.` });
    } else {
      events.push({ week, kind: "week-high", owners: [top.id], matchupId: top.g.matchup_id, weight: 1,
        fact: `${name(s, top.id)} had the week's top score, ${fmt(top.pts)}.` });
    }
    const blow = [...wk].sort((a, b) => (b.margin ?? 0) - (a.margin ?? 0))[0];
    const blowWinner = blow.winner === "HOME" ? blow.home_owner_id! : blow.away_owner_id!;
    const blowLoser = blow.winner === "HOME" ? blow.away_owner_id! : blow.home_owner_id!;
    if ((blow.margin ?? 0) > biggestMargin) {
      biggestMargin = blow.margin ?? 0;
      if (week > 1) events.push({ week, kind: "blowout", owners: [blowWinner, blowLoser], matchupId: blow.matchup_id, weight: 4,
        fact: `${name(s, blowWinner)} beat ${name(s, blowLoser)} by ${fmt(blow.margin ?? 0)}, the season's biggest margin so far.` });
    }
    const close = [...wk].sort((a, b) => (a.margin ?? 0) - (b.margin ?? 0))[0];
    if ((close.margin ?? 99) < 5 && close.winner !== "TIE") {
      const cw = close.winner === "HOME" ? close.home_owner_id! : close.away_owner_id!;
      const cl = close.winner === "HOME" ? close.away_owner_id! : close.home_owner_id!;
      events.push({ week, kind: "nail-biter", owners: [cw, cl], matchupId: close.matchup_id, weight: (close.margin ?? 5) < 2 ? 3 : 2,
        fact: `${name(s, cw)} edged ${name(s, cl)} by ${fmt(close.margin ?? 0)}.` });
    }
    // Upset: winner entered the week two or more wins behind the loser.
    if (week >= 3) for (const g of wk) {
      if (g.winner === "TIE") continue;
      const wId = g.winner === "HOME" ? g.home_owner_id! : g.away_owner_id!, lId = g.winner === "HOME" ? g.away_owner_id! : g.home_owner_id!;
      const before = (id: string) => prev.table.find(r => r.ownerId === id)!;
      const gap = before(lId).wins - before(wId).wins;
      if (gap >= 2) events.push({ week, kind: "upset", owners: [wId, lId], matchupId: g.matchup_id, weight: 2 + Math.min(3, gap - 1),
        fact: `${name(s, wId)} (${recordOf(before(wId))}) beat ${name(s, lId)} (${recordOf(before(lId))}).` });
    }
    // Bad beat: lost despite a top-three score that week. Lucky win: won with a bottom-three score.
    for (const row of scores.slice(0, 3)) if (!row.won && row.g.winner !== "TIE")
      events.push({ week, kind: "bad-beat", owners: [row.id, row.opp], matchupId: row.g.matchup_id, weight: 2,
        fact: `${name(s, row.id)} scored ${fmt(row.pts)} (a top-three score this week) and still lost to ${name(s, row.opp)}.` });
    for (const row of scores.slice(-3)) if (row.won)
      events.push({ week, kind: "lucky-win", owners: [row.id, row.opp], matchupId: row.g.matchup_id, weight: 2,
        fact: `${name(s, row.id)} won with ${fmt(row.pts)}, a bottom-three score this week (league median ${fmt(median)}).` });
    // Standings movement.
    const leader = s.table[0].ownerId;
    if (k > 1 && prev.table[0].ownerId !== leader)
      events.push({ week, kind: "new-leader", owners: [leader, prev.table[0].ownerId], matchupId: null, weight: 4,
        fact: `${name(s, leader)} took the No. 1 seed from ${name(s, prev.table[0].ownerId)}.` });
    if (k > 1) {
      const inNow = new Set(s.table.slice(0, rules.playoffTeams).map(r => r.ownerId));
      const inBefore = new Set(prev.table.slice(0, rules.playoffTeams).map(r => r.ownerId));
      for (const id of inNow) if (!inBefore.has(id))
        events.push({ week, kind: "into-playoffs", owners: [id], matchupId: null, weight: week >= 8 ? 4 : 2,
          fact: `${name(s, id)} moved into a playoff spot (seed ${s.table.find(r => r.ownerId === id)!.seed}).` });
      for (const id of inBefore) if (!inNow.has(id))
        events.push({ week, kind: "out-of-playoffs", owners: [id], matchupId: null, weight: week >= 8 ? 4 : 2,
          fact: `${name(s, id)} fell out of the playoff places (now seed ${s.table.find(r => r.ownerId === id)!.seed}).` });
    }
    for (const id of Object.keys(s.verdicts)) {
      const now = s.verdicts[id], was = prev.verdicts[id];
      if (now.playoff === "clinched" && was?.playoff !== "clinched")
        events.push({ week, kind: "clinched", owners: [id], matchupId: null, weight: 5, fact: `${name(s, id)} mathematically clinched a playoff spot.` });
      if (now.playoff === "eliminated" && was?.playoff !== "eliminated")
        events.push({ week, kind: "eliminated", owners: [id], matchupId: null, weight: 5, fact: `${name(s, id)} was mathematically eliminated.` });
      if (now.bye === "clinched" && was?.bye !== "clinched")
        events.push({ week, kind: "bye-clinched", owners: [id], matchupId: null, weight: 5, fact: `${name(s, id)} clinched a first-round bye.` });
    }
  }
  return events;
}

export const recordOf = (r: { wins: number; losses: number; ties: number }) =>
  `${Math.floor(r.wins - r.ties * 0.5)}–${r.losses}${r.ties ? `–${r.ties}` : ""}`;

/* ------------------------------------------------------------------------ */
/* The FFBFFL Stock Exchange                                                 */
/* ------------------------------------------------------------------------ */

export interface StockPoint { week: number; [ownerId: string]: number }

/**
 * Share price = 100 × (team's points so far) ÷ (league-average points so
 * far). 100 is exactly average; 110 means 10% more points than average.
 * Only completed regular-season weeks count.
 */
export function stockIndex(games: Matchup[], teams: TeamIdentity[], latestWeek: number): StockPoint[] {
  const own = new Map(teams.map(t => [t.ownerId, 0])); let leagueSum = 0;
  const out: StockPoint[] = [];
  for (let week = 1; week <= latestWeek; week++) {
    const wk = games.filter(g => g.week === week && g.completed);
    if (!wk.length) continue;
    const scores = wk.flatMap(g => [[g.home_owner_id!, g.home_score ?? 0], [g.away_owner_id!, g.away_score ?? 0]] as [string, number][]);
    const mean = scores.reduce((s, [, p]) => s + p, 0) / scores.length;
    leagueSum += mean;
    for (const [id, p] of scores) if (own.has(id)) own.set(id, own.get(id)! + p);
    const point: StockPoint = { week };
    for (const [id, sum] of own) point[id] = round2((100 * sum) / leagueSum);
    out.push(point);
  }
  return out;
}

/** Change in share price over the last `span` weeks of the series. */
export function movers(series: StockPoint[], ids: string[], span = 3): { ownerId: string; change: number }[] {
  if (series.length < 2) return [];
  const last = series[series.length - 1], first = series[Math.max(0, series.length - 1 - span)];
  return ids.map(id => ({ ownerId: id, change: round2((last[id] ?? 0) - (first[id] ?? 0)) }))
    .sort((a, b) => b.change - a.change);
}

/* ------------------------------------------------------------------------ */
/* Small helpers                                                             */
/* ------------------------------------------------------------------------ */

export function round2(n: number): number { return Math.round(n * 100) / 100; }

/** Last `n` completed results for a team, oldest first. */
export function form(games: Matchup[], ownerId: string, week: number, n = 3): ("W" | "L" | "T")[] {
  return games.filter(g => g.completed && g.week <= week && (g.home_owner_id === ownerId || g.away_owner_id === ownerId))
    .sort((a, b) => a.week - b.week).slice(-n)
    .map(g => g.winner === "TIE" ? "T" : (g.winner === "HOME") === (g.home_owner_id === ownerId) ? "W" : "L");
}

/** Remaining regular-season opponents for a team after `week`. */
export function remainingFor(games: Matchup[], ownerId: string, week: number): Matchup[] {
  return games.filter(g => g.week > week && (g.home_owner_id === ownerId || g.away_owner_id === ownerId))
    .sort((a, b) => a.week - b.week);
}
