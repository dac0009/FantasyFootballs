import { useMemo } from "react";
import { pct, total } from "../lib/format";
import { leagueAverageStandings, type LeagueAverageRow } from "../lib/leagueAverage";
import type { StandingsRow } from "../lib/types";
import { StatTable, type Column } from "./StatTable";
import { Metric, OwnerLink } from "./primitives";

/**
 * League record + record vs the weekly league average = total record.
 * Ranked by total win %, then points for.
 */
export function LeagueAverageTable({ rows }: { rows: StandingsRow[] }) {
  const table = useMemo(() => leagueAverageStandings(rows), [rows]);
  if (!table.length) return null;

  const columns: Column<LeagueAverageRow>[] = [
    {
      key: "team",
      header: "Team",
      align: "left",
      sortValue: (r) => r.team_name,
      cell: (r) => (
        <span style={{ display: "inline-flex", alignItems: "baseline", gap: "0.5rem" }}>
          <span style={{ color: "var(--color-low)", minWidth: "1.1rem", display: "inline-block" }}>{r.rank}</span>
          <OwnerLink ownerId={r.owner_id}>{r.team_name}</OwnerLink>
        </span>
      ),
    },
    {
      key: "league",
      header: "League",
      title: "Actual head-to-head record",
      sortValue: (r) => r.league_wins,
      cell: (r) => r.record,
    },
    {
      key: "vsavg",
      header: <Metric name="vs_average">vs Avg</Metric>,
      title: "Weeks at or above the league average count as a win",
      sortValue: (r) => r.vs_avg_wins,
      cell: (r) => r.vs_avg_record,
    },
    {
      key: "total",
      header: <Metric name="total_record">Total</Metric>,
      sortValue: (r) => r.total_win_pct,
      bar: (r) => r.total_win_pct,
      cell: (r) => <strong>{r.total_record}</strong>,
    },
    { key: "pct", header: "Win %", sortValue: (r) => r.total_win_pct, cell: (r) => pct(r.total_win_pct), secondary: true },
    { key: "pf", header: "PF", sortValue: (r) => r.points_for, cell: (r) => total(r.points_for), secondary: true },
  ];

  return (
    <div className="la-table">
    <StatTable
      rows={table}
      columns={columns}
      rowKey={(r) => r.owner_id}
      caption="League-average standings: league record plus record against the weekly league average"
    />
    <style>{`@media (max-width: 600px) { .la-table [data-secondary="true"] { display: none; } .la-table td:first-child { white-space: normal; } .la-table td:first-child > span { display: flex !important; } }`}</style>
    </div>
  );
}
