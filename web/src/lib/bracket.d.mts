import type { Matchup, SeasonPayload } from "./types";

export interface BracketTeam { owner_id: string; team_name: string; seed: number | null; score: number | null; live?: number | null }
export interface BracketSlot {
  index: number;
  week: number;
  /** final: played; scheduled: on ESPN, not played; set: both teams known, not on ESPN yet; tbd: waiting; bye */
  status: "final" | "scheduled" | "set" | "tbd" | "bye";
  top: BracketTeam | null;
  bottom: BracketTeam | null;
  winner: string | null;
  matchup_id: string | null;
  /** For later rounds: where each team comes from, while it's still undecided. */
  from: (string | null)[] | null;
}
export interface BracketRound { week: number; name: "Round 1" | "Semifinals" | "Championship"; slots: BracketSlot[] }
export interface Bracket {
  season: number;
  titleWeek: number;
  teams: number;
  rounds: BracketRound[];
  champion: BracketTeam | null;
  runnerUp: BracketTeam | null;
  alive: { owner_id: string; seed: number; team_name: string }[];
  eliminated: Record<string, string>;
  currentRound: string | null;
  currentWeek: number | null;
}
export function seedOrder(size: number): number[];
export function roundName(roundsLeft: number): string;
export function buildBracket(season: SeasonPayload | null | undefined): Bracket | null;
export function sideGames(season: SeasonPayload | null | undefined, week: number): Matchup[];

export interface FullSlot extends Omit<BracketSlot, "index" | "status"> {
  status: "final" | "scheduled" | "set" | "tbd" | "bye";
  stage: string | null;
}
export interface FullWeek {
  week: number;
  name: "Round 1" | "Semifinals" | "Championship";
  title: BracketSlot[];
  placement: FullSlot[];
  ladder: FullSlot[];
  /** Ladder games ESPN hasn't posted yet this week (shown as placeholders). */
  ladderPending: number;
}
export interface FullBracket extends Bracket {
  weeks: FullWeek[];
  ladderTeams: number;
  finish: { place: number; owner_id: string; team_name: string; seed: number | null }[] | null;
}
export function buildFullBracket(season: SeasonPayload | null | undefined): FullBracket | null;
export function postseasonRound(week: number | null | undefined, regularWeeks: number | null | undefined, playoffTeams: number | null | undefined): "Round 1" | "Semifinals" | "Championship" | null;

export interface RoadStep {
  round: "Round 1" | "Semifinals" | "Championship";
  week: number;
  index: number;
  result: "bye" | "won" | "lost" | "tied" | "next" | "later";
  me: BracketTeam | null;
  opponent: BracketTeam | null;
  waitingOn: string | null;
}
export interface TeamRoad {
  owner_id: string;
  seed: number | null;
  steps: RoadStep[];
  outRound: string | null;
  status: "champion" | "out" | "alive";
  winsToTitle: number;
}
export function teamRoad(bracket: Bracket | null | undefined, ownerId: string | null | undefined): TeamRoad | null;
export function bracketHeadline(bracket: Bracket | null | undefined): string | null;
