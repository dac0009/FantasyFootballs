/**
 * League-average standings: every team plays two games a week. One is the
 * real matchup; the other is against that week's league-average score
 * (at or above the average is a win, below it a loss). The total record adds
 * the two together. Regular season only, as in the standings rows it reads.
 */
export interface LeagueAverageInput {
  owner_id: string;
  team_name: string | null;
  wins: number;
  losses: number;
  ties: number;
  vs_avg_wins: number;
  vs_avg_losses: number;
  points_for: number | null;
}

export interface LeagueAverageRow {
  rank: number;
  owner_id: string;
  team_name: string;
  league_wins: number;
  vs_avg_wins: number;
  record: string;
  vs_avg_record: string;
  total_wins: number;
  total_losses: number;
  total_ties: number;
  total_record: string;
  total_win_pct: number | null;
  points_for: number | null;
}

export function formatRecord(wins: number, losses: number, ties: number): string {
  return ties ? `${wins}-${losses}-${ties}` : `${wins}-${losses}`;
}

export function leagueAverageStandings(rows: readonly LeagueAverageInput[]): LeagueAverageRow[] {
  const built = rows.map((r) => {
    const vsW = r.vs_avg_wins ?? 0;
    const vsL = r.vs_avg_losses ?? 0;
    const total_wins = r.wins + vsW;
    const total_losses = r.losses + vsL;
    const total_ties = r.ties;
    const games = total_wins + total_losses + total_ties;
    return {
      rank: 0,
      owner_id: r.owner_id,
      team_name: r.team_name ?? r.owner_id,
      league_wins: r.wins + 0.5 * r.ties,
      vs_avg_wins: vsW,
      record: formatRecord(r.wins, r.losses, r.ties),
      vs_avg_record: formatRecord(vsW, vsL, 0),
      total_wins,
      total_losses,
      total_ties,
      total_record: formatRecord(total_wins, total_losses, total_ties),
      total_win_pct: games ? (total_wins + 0.5 * total_ties) / games : null,
      points_for: r.points_for,
    };
  });
  built.sort(
    (a, b) =>
      (b.total_win_pct ?? -1) - (a.total_win_pct ?? -1) ||
      (b.points_for ?? 0) - (a.points_for ?? 0) ||
      a.team_name.localeCompare(b.team_name),
  );
  built.forEach((row, i) => (row.rank = i + 1));
  return built;
}
