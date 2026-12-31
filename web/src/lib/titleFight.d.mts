import type { Bracket, BracketSlot, BracketTeam } from "./bracket.mjs";
import type { H2HRecord, Player, RosterRow, SeasonIndexRow } from "./types";

export type TitleGame = BracketSlot & { top: BracketTeam; bottom: BracketTeam };
export interface PastTitle {
  season: number;
  winner: string;
  loser: string | null;
  loserName: string | null;
  /** The two finalists played each other for that title. */
  rematch: boolean;
  /** Winner's score first. Only known when the two met. */
  score: [number, number] | null;
}
export function titleGame(bracket: Bracket | null | undefined): TitleGame | null;
export function callNames(a: string, b: string): [string, string];
export function pastTitles(seasons: SeasonIndexRow[] | null | undefined, a: string, b: string, current: number, h2h: H2HRecord | null | undefined): PastTitle[];
export function titleStory(input: { titles: PastTitle[]; a: string; b: string; names: [string, string]; season: number }): string;
export function topStarters(roster: RosterRow[] | null | undefined, players: Player[] | null | undefined, owner: string, week: number, count?: number): { player: Player; points: number }[];
