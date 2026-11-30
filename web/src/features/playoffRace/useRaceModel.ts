import { useMemo } from "react";
import type { CurrentPayload, Matchup, OwnerIndexRow, PlayoffPicture, StandingsRow } from "../../lib/types";
import { simulateScenario, type Picks, type ScenarioRow, type SeedRules } from "../../lib/playoffScenario";
import {
  buildEvents, buildSnapshots, enumerateVerdicts, inferDivisions, regularGames, stockIndex,
  type RaceEvent, type RaceRules, type Snapshot, type TeamIdentity, type Enumeration, type Verdict,
} from "./raceEngine";
import { cleanName, tagFor } from "./copy";

export const SIMULATIONS = 3000;

export interface RaceTeam {
  ownerId: string;
  name: string;
  tag: string;
  ownerName: string;
  standing: StandingsRow;
}

export interface RaceModel {
  season: number;
  latestWeek: number;
  regularSeasonWeeks: number;
  rules: RaceRules;
  seedRules: SeedRules;
  games: Matchup[];            // this season's regular-season games (played and unplayed)
  remaining: Matchup[];        // unplayed after the latest week
  teams: RaceTeam[];
  byId: Map<string, RaceTeam>;
  snapshots: Snapshot[];
  events: RaceEvent[];
  current: Enumeration;
  picture: PlayoffPicture | null;
  /** Baseline odds from the shared simulator with the league's rules. Null without a scoring model. */
  baseline: ScenarioRow[] | null;
  stock: ReturnType<typeof stockIndex>;
  divisionNames: string[];
  /** True when our seeding rules reproduce ESPN's current seeds. Certainty verdicts are only shown when true. */
  rulesVerified: boolean;
}

/** Division names aren't in ESPN's public payload; these are the 2026 league's (see league rules doc). */
const DIVISION_NAMES: Record<string, string> = { "tyler-kuiken": "Cancun", "abhik-patel": "Galveston" };

export function useRaceModel(current: CurrentPayload, matchups: Matchup[], owners: OwnerIndexRow[] | null): RaceModel {
  return useMemo(() => {
    const season = current.season;
    const regularSeasonWeeks = current.regular_season_weeks ?? Math.max(0, ...matchups.filter(g => g.season === season && g.game_type === "regular").map(g => g.week));
    const picture = current.playoff_picture;
    const playoffTeams = picture?.playoff_teams ?? current.playoff_team_count ?? 6;
    let divisions = inferDivisions(matchups, season);
    if (divisions && new Set(Object.values(divisions)).size > playoffTeams) divisions = null;
    const divisionCount = divisions ? new Set(Object.values(divisions)).size : 0;
    const rules: RaceRules = {
      playoffTeams,
      // With divisions the division winners take the byes (verified against ESPN's seeds).
      byes: divisions ? divisionCount : picture?.byes ?? 0,
      divisions, headToHead: true, regularSeasonWeeks,
    };
    const games = regularGames(matchups, season, rules);
    const latestWeek = Math.min(current.latest_completed_week ?? 0, regularSeasonWeeks);
    const ownerNames = new Map((owners ?? []).map(o => [o.owner_id, o.name]));
    const teams: RaceTeam[] = current.standings.map(s => ({
      ownerId: s.owner_id, name: cleanName(s.team_name), tag: tagFor(s.owner_id, s.team_name ?? ""),
      ownerName: ownerNames.get(s.owner_id) ?? s.owner_id, standing: s,
    }));
    const identities: TeamIdentity[] = teams.map(t => ({ ownerId: t.ownerId, teamName: t.name }));
    let snapshots = buildSnapshots(games, identities, rules, latestWeek);
    const remaining = games.filter(g => g.week > latestWeek && !g.completed);
    let enumeration = enumerateVerdicts(snapshots[snapshots.length - 1].table, remaining, rules);
    // Safety net: if our rules don't reproduce ESPN's own current seeds (for
    // example a season whose divisions can't be read from the schedule),
    // never claim a clinch or an elimination.
    const espnSeed = new Map(current.standings.map(s => [s.owner_id, s.playoff_seed]));
    const rulesVerified = latestWeek > 0 && snapshots[snapshots.length - 1].table.every(r => espnSeed.get(r.ownerId) == null || espnSeed.get(r.ownerId) === r.seed)
      && snapshots[snapshots.length - 1].table.some(r => espnSeed.get(r.ownerId) != null);
    if (!rulesVerified && remaining.length) {
      const open = (v: Record<string, Verdict>) => Object.fromEntries(Object.keys(v).map(id => [id, { playoff: "alive", bye: "alive" } as Verdict]));
      snapshots = snapshots.map(s => ({ ...s, verdicts: open(s.verdicts) }));
      enumeration = { ...enumeration, method: "bound", verdicts: open(enumeration.verdicts), paths: null };
    }
    const events = buildEvents(games, snapshots, rules);
    const seedRules: SeedRules = { divisions, headToHead: true, completed: games.filter(g => g.completed), byes: rules.byes };
    const baseline = picture && remaining.length
      ? simulateScenario(current.standings, remaining, picture, {}, SIMULATIONS, seedRules) : null;
    const divisionNames: string[] = [];
    if (divisions) for (const [owner, label] of Object.entries(DIVISION_NAMES)) if (divisions[owner] != null) divisionNames[divisions[owner]] = label;
    for (let d = 0; d < divisionCount; d++) divisionNames[d] ??= `Division ${d + 1}`;
    return {
      season, latestWeek, regularSeasonWeeks, rules, seedRules, games, remaining, teams,
      byId: new Map(teams.map(t => [t.ownerId, t])), snapshots, events, current: enumeration,
      picture, baseline, stock: stockIndex(games, identities, latestWeek), divisionNames, rulesVerified,
    };
  }, [current, matchups, owners]);
}

/** Odds under a set of picks, from the same simulator and rules as the baseline. */
export function scenarioOdds(model: RaceModel, picks: Picks): ScenarioRow[] | null {
  if (!model.picture || !model.remaining.length) return null;
  return simulateScenario(model.teams.map(t => t.standing), model.remaining, model.picture, picks, SIMULATIONS, model.seedRules);
}

/** P(home beats away) from the published scoring models: the pipeline's own formula. */
export function winProbability(picture: PlayoffPicture | null, home: string, away: string): number | null {
  const h = picture?.teams.find(t => t.owner_id === home)?.model, a = picture?.teams.find(t => t.owner_id === away)?.model;
  if (!h || !a) return null;
  const sd = Math.sqrt(h.sd ** 2 + a.sd ** 2);
  return sd > 0 ? normalCdf((h.mean - a.mean) / sd) : 0.5;
}

function normalCdf(x: number): number {
  // Abramowitz–Stegun 7.1.26 approximation of erf, |error| < 1.5e-7.
  const z = Math.abs(x) / Math.SQRT2, t = 1 / (1 + 0.3275911 * z);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z);
  return 0.5 * (1 + Math.sign(x) * erf);
}

export const pct = (n: number | null | undefined, digits = 1) => n == null ? "—" : `${(100 * n).toFixed(digits)}%`;
