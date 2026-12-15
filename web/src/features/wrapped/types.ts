/** Shape of data/wrapped/<season>.json, written by pipeline/wrapped.py. */

export interface WPlayer { player_id: number; name: string; position: string; nfl_team: string }
export interface WGame {
  week: number; score: number; opponent_owner_id: string | null; opponent_team_name: string;
  opponent_score: number; result: "W" | "L" | "T"; margin: number;
}
export interface WWeek extends WGame { median: number; week_rank: number; top_score: boolean }
export interface WPick extends WPlayer {
  overall_pick: number; round: number; round_pick: number | null; season_points: number;
  value_rank: number | null; value: number | null;
}
export interface WTeamRef { owner_id: string; name: string; team_name: string }

export interface SceneData {
  letter: Record<string, never>;
  share: Record<string, never>;
  opener: {
    team_name: string; record: string; wins: number; losses: number; ties: number; seed: number;
    made_playoffs: boolean; bye: boolean; points_for: number; points_rank: number; avg_score: number;
    league_size: number; playoff_teams: number;
  };
  rollercoaster: { weeks: WWeek[]; best: WWeek; worst: WWeek; crowns: number; above_median: number };
  streak: { results: string[]; longest_win: number; longest_loss: number };
  heartbreak: {
    closest_loss: WGame | null; closest_win: WGame | null; biggest_win: WGame | null; worst_loss: WGame | null;
    close_losses: number; close_wins: number;
  };
  mvp: {
    mvp: WPlayer & { points: number; weeks: number; share: number };
    ride_or_die: WPlayer & { weeks: number; points: number };
    best_single_game: (WPlayer & { week: number; points: number }) | null;
    top_players: (WPlayer & { points: number; weeks: number })[];
  };
  bench: {
    regret: number; per_week: number; rank: number; efficiency: number; efficiency_rank: number;
    worst_week: { week: number; regret: number; actual: number; optimal: number; result: string; opponent_score: number } | null;
    painful_sit: {
      week: number; cost: number; benched: WPlayer & { points: number }; started: WPlayer & { points: number };
      result: string; margin: number; would_have_flipped: boolean;
    } | null;
    lineup_losses: { week: number; actual: number; optimal: number; opponent_score: number; opponent_team_name: string }[];
    weekly_regret: Record<string, number>;
  };
  draft: {
    first_pick: WPick; picks: WPick[]; steal: WPick | null; bust: WPick | null;
    draft_share: number | null; draft_share_rank: number | null;
  };
  luck: {
    wins: number; losses: number; record: string; expected_wins: number; schedule_luck: number;
    all_play_record: string; all_play_win_pct: number; luck_rank: number; points_against: number;
    points_against_rank: number;
  };
  name_game: { names: { name: string; first_season: number; last_season: number }[] };
  time_machine: {
    first_season: number; seasons_played: number;
    first: { team_name: string; record: string; final_rank: number | null; first_pick: (WPlayer & { round: number; overall_pick: number }) | null };
    now: { team_name: string; record: string; first_pick: WPick | null };
    career: { record: string; games: number; points_for: number; playoff_appearances: number; championships: number;
      high_score: { season: number; week: number; score: number } | null };
  };
  trophies: {
    titles: number[]; runner_ups: number[]; thirds?: number[]; playoff_seasons: number[]; past_seasons: number[];
    seasons_since_title: number | null; best_finish: number | null; in_playoffs_now: boolean;
  };
  mirror: {
    then: { season: number; team_name: string; record: string; wins: number; avg_score: number; final_rank: number | null;
      seed: number | null; made_playoffs: boolean; is_champion: boolean; is_runner_up: boolean };
    now: { season: number; team_name: string; record: string; wins: number; avg_score: number; seed: number; made_playoffs: boolean };
    win_change: number;
  };
  rival: {
    owner_id: string; name: string; team_name: string;
    all_time: { record: string; wins: number; losses: number; meetings: number };
    this_year: WGame[];
  };
  badges: { badges: { key: string; value: number }[] };
  archetype: { key: string; strength: number };
}
export type SceneType = keyof SceneData;

export interface OwnerWrap {
  owner_id: string; name: string; team_name: string; theme: number; rank: number;
  headline: SceneType | null; archetype: { key: string; strength: number };
  scenes: SceneType[]; data: Partial<SceneData>;
}

export interface LeagueGame extends WTeamRef { week: number; score: number; opponent: WTeamRef | null; opponent_score: number; margin: number }
export interface LeagueWrap {
  totals: { points: number; games: number; average: number; games_150_plus: number; games_under_100: number; teams: number };
  standings: (WTeamRef & { rank: number; seed: number; record: string; points_for: number })[];
  playoff_teams: number;
  highest: LeagueGame; lowest: LeagueGame; blowout: LeagueGame; closest: LeagueGame;
  luckiest: WTeamRef & { record: string; all_play_record: string; schedule_luck: number };
  unluckiest: WTeamRef & { record: string; all_play_record: string; schedule_luck: number };
  crowns: (WTeamRef & { weeks: number })[];
  bench: { total: number; worst: (WTeamRef & { week: number; regret: number; actual: number; optimal: number; result: string }) | null };
  top_player: (WPlayer & { points: number; owner: WTeamRef }) | null;
  journeyman: (WPlayer & { teams: number }) | null;
  steal: (WPick & { owner: WTeamRef }) | null;
  bust: (WPick & { owner: WTeamRef }) | null;
  archetypes: (WTeamRef & { key: string })[];
}

export interface WrappedPayload {
  season: number; edition: string; regular_season_weeks: number; is_final: boolean;
  league: LeagueWrap; order: string[]; owners: Record<string, OwnerWrap>;
}
