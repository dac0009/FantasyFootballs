import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { EditableText } from "../../components/Editorial";
import { PlayerFace, faceCss } from "../../components/PlayerFace";
import type { BracketTeam, FullBracket } from "../../lib/bracket.mjs";
import { useHeadToHead, useOwnerIndex, usePlayers, useRoster, useSeasonIndex, useTitlePrediction, pairKey } from "../../lib/data";
import { points } from "../../lib/format";
import { callNames, pastTitles, titleStory, topPlayers, type TitleGame } from "../../lib/titleFight.mjs";
import type { SeasonPayload, TitlePrediction } from "../../lib/types";
import { Vehicle, vehicleFor } from "../playoffRace/vehicles";
import { Trophy } from "../wrapped/objects";
import "./titleFight.css";

/**
 * The championship game as a fight poster. It takes over the top of the
 * playoff stage once both finalists are known, shows the live score when a
 * refresh catches the game in progress, and crowns the winner at the end.
 */
export function TitleFight({ game, bracket, season, kicker, actions, tape }: {
  game: TitleGame; bracket: FullBracket; season: SeasonPayload; kicker: ReactNode; actions?: ReactNode; tape: ReactNode;
}) {
  const owners = useOwnerIndex();
  const seasons = useSeasonIndex();
  const h2h = useHeadToHead();
  const roster = useRoster(bracket.season);
  const players = usePlayers();
  const prediction = useTitlePrediction();

  const [a, b] = [game.top, game.bottom];
  const fullName = (t: BracketTeam) => (owners.state === "ready" ? owners.data.find((o) => o.owner_id === t.owner_id)?.name : null) ?? nameFromId(t.owner_id);
  const names = callNames(fullName(a), fullName(b));
  const pair = h2h.state === "ready" ? h2h.data[pairKey(a.owner_id, b.owner_id)] ?? null : null;
  const titles = seasons.state === "ready" ? pastTitles(seasons.data, a.owner_id, b.owner_id, bracket.season, pair) : [];

  const final = game.status === "final";
  const live = !final && (a.live != null || b.live != null);
  const winner = final ? [a, b].find((t) => t.owner_id === game.winner) ?? null : null;
  const loser = winner === a ? b : a;
  const nameOf = (id: string) => (id === a.owner_id ? names[0] : names[1]);
  const met = pair?.meetings.some((m) => m.season === bracket.season && m.week < bracket.titleWeek);

  const headline = winner ? `${nameOf(winner.owner_id)} wins the ${bracket.season} title` : `${names[0]} vs ${names[1]}`;
  const story = winner
    ? `${winner.team_name} beat ${loser.team_name} ${points(winner.score, 2)}–${points(loser.score, 2)} in the championship.`
    : seasons.state === "ready" && h2h.state !== "loading"
      ? titleStory({ titles, a: a.owner_id, b: b.owner_id, names, season: bracket.season })
      : "";

  const best = [a, b].map((t) => roster.state === "ready" && players.state === "ready"
    ? topPlayers(roster.data, players.data, t.owner_id) : []);
  const pick = prediction.state === "ready" && prediction.data?.matchup_id === game.matchup_id ? prediction.data : null;

  return (
    <div className={`tf${final ? " is-final" : ""}`}>
      <style>{faceCss}</style>
      <div className="tf-top">
        <p className="ps-kicker">{kicker}</p>
        <h1 id="ps-title" className="ps-title">
          {winner
            ? <EditableText id={`playoffs.${bracket.season}.champion.headline`} fallback={headline} />
            : <EditableText id={`playoffs.${bracket.season}.final.headline`} fallback={headline} />}
        </h1>
        {winner
          ? <EditableText id={`playoffs.${bracket.season}.champion.intro`} fallback={story} as="p" className="tf-story" />
          : <EditableText id={`playoffs.${bracket.season}.final.intro`} fallback={story} as="p" className="tf-story" />}
        {actions ? <div className="ps-actions">{actions}</div> : null}
      </div>

      <div className="tf-ring">
        {[a, b].map((t, i) => {
          const row = season.standings.find((s) => s.owner_id === t.owner_id);
          const won = seasons.state !== "ready" ? [] : titles.filter((x) => x.winner === t.owner_id).map((x) => x.season).concat(winner === t ? bracket.season : []);
          const color = vehicleFor(t.owner_id).accent;
          const score = t.score ?? (live ? t.live ?? 0 : null);
          const lost = !!winner && winner !== t;
          return (
            <Link key={t.owner_id} to={`/owners/${t.owner_id}`} className={`tf-corner is-${i ? "right" : "left"}${lost ? " is-lost" : ""}`}
              style={{ "--tf-bg": color, "--tf-fg": inkOn(color) } as CSSProperties}>
              <svg className="tf-car" viewBox="-66 -70 132 76" aria-hidden="true">
                <g transform={i ? "scale(-1 1)" : undefined}><Vehicle ownerId={t.owner_id} wrecked={lost} ornament={i ? -1 : 1} /></g>
              </svg>
              <span className="tf-name">{names[i]}</span>
              <span className="tf-team">{t.team_name}</span>
              <span className="tf-meta">Seed {t.seed}{row?.record ? ` · ${row.record}` : ""}</span>
              {score != null ? <span className="tf-score">{points(score, 2)}</span> : null}
              {won.length ? <span className="tf-titles">{won.length === 1 ? "Champion" : `${won.length}-time champion`} · {won.join(", ")}</span> : null}
            </Link>
          );
        })}
        <div className="tf-mid" aria-hidden="true">
          <Trophy size={96} tone="gold" />
          <b>{final ? "Final" : live ? "Live" : "vs"}</b>
        </div>
      </div>

      <div className="tf-below">
        <section aria-label="Tale of the tape">
          <h2 className="tf-h">Tale of the tape</h2>
          <div className="tf-tape-names" aria-hidden="true"><span>{names[0]}</span><span>{names[1]}</span></div>
          {tape}
          {pair ? (
            <p className="tf-note">
              {seriesLine(pair.left_owner_id === a.owner_id ? [pair.overall.left_wins, pair.overall.right_wins] : [pair.overall.right_wins, pair.overall.left_wins], names)}
              {!final && !met ? " They haven't played each other this season." : ""}{" "}
              <Link to={`/head-to-head?a=${a.owner_id}&b=${b.owner_id}`} className="ps-link">Full rivalry</Link>
            </p>
          ) : null}
        </section>

        {pick ? <ModelPick pick={pick} sides={[a, b]} names={names} winner={winner?.owner_id ?? null} /> : null}

        {best[0].length && best[1].length ? (
          <section aria-label="Best players this season">
            <h2 className="tf-h">Best players</h2>
            <div className="tf-stars">
              {best.map((list, i) => (
                <div key={names[i]}>
                  <p>{names[i]}</p>
                  <ul>
                    {list.map(({ player, points: pts }) => (
                      <li key={player.player_id}>
                        <PlayerFace player={{ ...player, position: player.position ?? "" }} size={34} showTeam={false} />
                        <span>{player.name}</span><b>{points(pts, 1)}</b>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <p className="tf-note">Points scored in their starting lineup this season.</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}

/** The pipeline's prediction (pipeline/title_model.py), locked before the title week. */
function ModelPick({ pick, sides, names, winner }: {
  pick: TitlePrediction; sides: [BracketTeam, BracketTeam]; names: [string, string]; winner: string | null;
}) {
  const teams = sides.map((t) => pick.teams.find((x) => x.owner_id === t.owner_id));
  const [x, y] = teams;
  if (!x || !y) return null;
  const left = Math.round(x.win_prob * 100);
  const chance = [left, 100 - left];
  const fav = sides[0].owner_id === pick.favorite_owner_id ? 0 : 1;
  return (
    <section aria-label="Model prediction">
      <h2 className="tf-h">The model's pick</h2>
      <p className="tf-pick">{names[fav]} <b>by {Math.max(1, Math.round(pick.margin))}</b></p>
      <div className="tf-odds" role="img" aria-label={`${names[0]} ${chance[0]}% to win, ${names[1]} ${chance[1]}%`}>
        {sides.map((t, i) => {
          const color = vehicleFor(t.owner_id).accent;
          return <span key={t.owner_id} style={{ flexGrow: chance[i], background: color, color: inkOn(color) }}>{chance[i]}%</span>;
        })}
      </div>
      <div className="tf-tape-names" aria-hidden="true"><span>{names[0]}</span><span>{names[1]}</span></div>
      <p className="tf-note">
        {winner ? `The model got this one ${winner === pick.favorite_owner_id ? "right" : "wrong"}. ` : ""}
        Based on season scoring and the ESPN projection for each week {x.lineup_week} lineup ({points(x.lineup_projection, 1)} vs {points(y.lineup_projection, 1)}).
        {pick.backtest.accuracy != null ? ` Tested on ${pick.backtest.games} past league games, its favorite won ${Math.round(pick.backtest.accuracy * 100)}%.` : ""}
      </p>
    </section>
  );
}

function seriesLine([x, y]: [number, number], names: [string, string]) {
  if (x === y) return `The all-time series is tied ${x}–${y}.`;
  return `${x > y ? names[0] : names[1]} leads the all-time series ${Math.max(x, y)}–${Math.min(x, y)}.`;
}

const nameFromId = (id: string) => id.split("-").map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");

/** Black or cream, whichever reads better on `hex`. */
function inkOn(hex: string) {
  const lin = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2] > 0.2 ? "#1a1a1a" : "#f6efdf";
}
