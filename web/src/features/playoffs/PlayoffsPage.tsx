import { Link, Navigate } from "react-router-dom";
import { EditableText } from "../../components/Editorial";
import { Band, ErrorState, Loading } from "../../components/primitives";
import { bracketHeadline, buildFullBracket } from "../../lib/bracket.mjs";
import { useSeason } from "../../lib/data";
import type { Meta } from "../../lib/types";
import { FullBracketBoard } from "./Bracket";
import { PlayoffStage } from "./PlayoffStage";

/** /playoffs: every team's postseason for the current season, live through the final. */
export default function PlayoffsPage({ meta }: { meta: Meta }) {
  const season = useSeason(meta.current_season);
  if (season.state === "loading") return <div className="shell"><Loading what="the bracket" /></div>;
  if (season.state === "error") return <div className="shell"><ErrorState error={season.error} what="The bracket" /></div>;

  const bracket = buildFullBracket(season.data);
  // Before the bracket exists the regular-season race is the playoff story.
  if (!bracket) return <Navigate replace to="/playoff-race" />;

  const byes = bracket.rounds[0]?.slots.filter((s) => s.status === "bye").length ?? 0;
  const teamsTotal = bracket.teams + bracket.ladderTeams;

  return (
    <div className="shell">
      <PlayoffStage
        bracket={bracket}
        season={season.data}
        kicker={<><b>{bracket.champion ? "Final" : `Week ${bracket.currentWeek}`}</b>The {bracket.season} postseason{bracket.currentRound ? ` · ${bracket.currentRound}` : ""} · {meta.league.name}</>}
        title={<EditableText id="playoffs.headline" fallback={bracketHeadline(bracket) ?? "The playoffs"} />}
        deck={<EditableText id="playoffs.intro" fallback="" as="p" className="poster-deck" />}
      />

      <Band
        title={<EditableText id="playoffs.bracket.title" fallback="Every game, week by week" />}
        note={`All ${teamsTotal} teams. ${bracket.teams} play for the title${byes ? ` (the top ${byes} seeds had byes)` : ""}, Round 1 losers play for 5th, semifinal losers for 3rd, and the rest play the consolation ladder. Tap a game for the box score.`}
      />
      <FullBracketBoard bracket={bracket} />

      <p style={{ marginTop: "2rem", display: "flex", flexWrap: "wrap", gap: ".7rem" }}>
        <Link to="/playoff-race" className="pill">Replay the regular-season race</Link>
        <Link to={`/seasons/${bracket.season}`} className="pill">Every {bracket.season} game</Link>
      </p>
    </div>
  );
}
