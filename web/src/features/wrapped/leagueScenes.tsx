import type { CSSProperties, ReactNode } from "react";
import { Link } from "react-router-dom";
import { ARCHETYPES, dash, firstName, num, ordinal } from "./copy.mjs";
import { Count, Emblem, FlapRow, Scoreboard, Stamp, Words } from "./objects";
import { themeFor, themeStyle } from "./themes";
import type { LeagueWrap, WrappedPayload } from "./types";

export const LEAGUE_SCENES = ["open", "standings", "highs", "blowout", "luck", "bench", "player", "draft", "types", "outro"] as const;
export type LeagueScene = (typeof LEAGUE_SCENES)[number];

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** First name, plus a last initial when two owners share it ("Dylan W."). */
function shortName(name: string, everyone: string[]): string {
  const first = firstName(name);
  const twins = everyone.filter((n) => firstName(n) === first).length > 1;
  const last = name.trim().split(/\s+/).slice(1).join(" ");
  return twins && last ? `${first} ${last[0]}.` : first;
}

function Scene({ type, children, title, body, note }: { type: string; children: ReactNode; title: string; body: string; note?: string }) {
  return (
    <section className={`w-scene w-scene-${type}`}>
      <div className="w-stage">{children}</div>
      <Words title={title} body={body} note={note} />
    </section>
  );
}

export function leagueSceneAvailable(scene: LeagueScene, L: LeagueWrap): boolean {
  if (scene === "player") return !!L.top_player;
  if (scene === "draft") return !!(L.steal || L.bust);
  if (scene === "bench") return !!L.bench.worst;
  return true;
}

export function LeagueSceneView({ scene, payload }: { scene: LeagueScene; payload: WrappedPayload }) {
  const L = payload.league, season = payload.season;
  switch (scene) {
    case "open":
      return (
        <Scene type="l-open" title={`The ${season} regular season.`} body={`${L.totals.teams} teams, ${L.totals.games} games, ${payload.regular_season_weeks} weeks. Here's how it went.`} note="Press play">
          <div className="w-tape">
            <div className="w-tape-label"><span>FFBFFL</span><b>{season}</b><small>Regular season</small></div>
            <div className="w-tape-reels"><i /><i /></div>
          </div>
          <div className="w-bigstat"><Count to={L.totals.points} digits={0} delay={600} duration={2200} /><small>points scored</small></div>
        </Scene>
      );
    case "standings": {
      const width = Math.min(22, Math.max(...L.standings.map((s) => s.team_name.length)));
      return (
        <Scene type="l-standings" title="Final standings." body={`The top ${L.playoff_teams} made the playoffs. Seeds 1 and 2 get a bye.`} note="Locked in">
          <div className="w-departures w-departures-compact">
            {L.standings.map((s, i) => (
              <div key={s.owner_id} className={`w-departures-line${i === L.playoff_teams - 1 ? " is-cutline" : ""}`} style={delay(i * 140)}>
                <span className="w-departures-year">{s.seed ?? s.rank}</span>
                <FlapRow text={s.team_name} width={width} delay={150 + i * 140} />
                <span className="w-departures-rec">{dash(s.record)}</span>
              </div>
            ))}
          </div>
        </Scene>
      );
    }
    case "highs":
      return (
        <Scene type="l-highs" title={`${num(L.highest.score)} and ${num(L.lowest.score)}.`} body={`The best week of the year belonged to ${firstName(L.highest.name)} in Week ${L.highest.week}. The worst was ${firstName(L.lowest.name)}'s, in Week ${L.lowest.week}.`} note="Highs and lows">
          <div className="w-board-stack">
            <Scoreboard caption={`Season high · Week ${L.highest.week}`} home={{ name: L.highest.team_name, score: L.highest.score }} away={{ name: L.highest.opponent?.team_name ?? "Opponent", score: L.highest.opponent_score }} />
            <Scoreboard caption={`Season low · Week ${L.lowest.week}`} home={{ name: L.lowest.team_name, score: L.lowest.score }} away={{ name: L.lowest.opponent?.team_name ?? "Opponent", score: L.lowest.opponent_score }} crack />
          </div>
        </Scene>
      );
    case "blowout":
      return (
        <Scene type="l-blowout" title={`Won by ${num(L.blowout.margin)}. Won by ${num(L.closest.margin, 2)}.`} body={`The biggest blowout: ${firstName(L.blowout.name)} over ${firstName(L.blowout.opponent?.name)} in Week ${L.blowout.week}. The closest finish: ${firstName(L.closest.name)} over ${firstName(L.closest.opponent?.name)} in Week ${L.closest.week}.`} note="Margins">
          <div className="w-board-stack">
            <Scoreboard caption={`Biggest blowout · Week ${L.blowout.week}`} home={{ name: L.blowout.team_name, score: L.blowout.score }} away={{ name: L.blowout.opponent?.team_name ?? "", score: L.blowout.opponent_score }} />
            <Scoreboard caption={`Closest game · Week ${L.closest.week}`} home={{ name: L.closest.team_name, score: L.closest.score }} away={{ name: L.closest.opponent?.team_name ?? "", score: L.closest.opponent_score }} />
          </div>
        </Scene>
      );
    case "luck":
      return (
        <Scene type="l-luck" title="Luck is real." body={`${firstName(L.luckiest.name)} went ${dash(L.luckiest.record)} with scores worth ${dash(L.luckiest.all_play_record)} against the whole league. ${firstName(L.unluckiest.name)} went ${dash(L.unluckiest.record)} with ${dash(L.unluckiest.all_play_record)}.`} note="Horseshoe vs. black cat">
          <div className="w-poster">
            <span className="w-poster-top">Luckiest vs. unluckiest</span>
            <div className="w-poster-fighters">
              <b className={`w-poster-left${firstName(L.luckiest.name).length > 6 ? " is-long" : ""}`}>{firstName(L.luckiest.name)}</b>
              <span className="w-poster-vs">vs</span>
              <b className={`w-poster-right${firstName(L.unluckiest.name).length > 6 ? " is-long" : ""}`}>{firstName(L.unluckiest.name)}</b>
            </div>
            <dl className="w-poster-tape">
              <div><dt>Record</dt><dd>{dash(L.luckiest.record)} · {dash(L.unluckiest.record)}</dd></div>
              <div><dt>Luck</dt><dd>+{num(L.luckiest.schedule_luck)} · {num(L.unluckiest.schedule_luck)} wins</dd></div>
            </dl>
          </div>
        </Scene>
      );
    case "bench": {
      const w = L.bench.worst!;
      return (
        <Scene type="l-bench" title={`${num(L.bench.total, 0)} points on benches.`} body={`That's how many points better lineups would have added, league-wide. Worst single week: ${firstName(w.name)} in Week ${w.week}, ${num(w.regret)} points short of the best lineup${w.result === "L" ? ", in a loss" : ""}.`} note="Gone, not forgotten">
          <div className="w-graveyard">
            <span className="w-fog" aria-hidden="true" />
            <div className="w-tomb is-big" style={delay(400)}><span>R.I.P.</span><b><Count to={L.bench.total} digits={0} delay={700} /></b><small>all season</small></div>
            <div className="w-tomb" style={delay(900)}><span>R.I.P.</span><b>{num(w.regret)}</b><small>{firstName(w.name)}, Wk {w.week}</small></div>
            <div className="w-dirt" />
          </div>
        </Scene>
      );
    }
    case "player": {
      const p = L.top_player!;
      const words = p.name.split(" ");
      return (
        <Scene type="l-player" title={p.name} body={`${num(p.points)} points in ${firstName(p.owner.name)}'s lineup, the most from any one player.${L.journeyman ? ` Most-traveled: ${L.journeyman.name} started for ${L.journeyman.teams} different teams.` : ""}`} note="Player of the year">
          <div className="w-spot">
            <span className="w-spot-beam" aria-hidden="true" />
            <div className="w-spot-name">{words.map((w, i) => <span key={i} style={delay(500 + i * 220)}>{w}</span>)}</div>
            <div className="w-spot-tag">{p.position} · {p.nfl_team} · {p.owner.team_name}</div>
            <div className="w-spot-points"><Count to={p.points} delay={1100} duration={1800} /><small>pts</small></div>
          </div>
        </Scene>
      );
    }
    case "draft":
      return (
        <Scene type="l-draft" title="Draft day, graded." body={[L.steal ? `${L.steal.name} went ${ordinal(L.steal.overall_pick)} overall to ${firstName(L.steal.owner.name)} and scored like the ${ordinal(L.steal.value_rank ?? 0)}-best pick.` : "", L.bust ? `${L.bust.name} went ${ordinal(L.bust.overall_pick)} overall to ${firstName(L.bust.owner.name)} and scored ${num(L.bust.season_points)}.` : ""].join(" ").trim()} note="Hindsight is 20/20">
          <div className="w-prints">
            {L.steal ? <figure className="w-print" style={delay(500)}><b>{L.steal.name}</b><span>Pick {L.steal.overall_pick} · {firstName(L.steal.owner.name)}</span><Stamp tone="hot" delay={1200} angle={-9}>Steal</Stamp></figure> : null}
            {L.bust ? <figure className="w-print" style={delay(900)}><b>{L.bust.name}</b><span>Pick {L.bust.overall_pick} · {firstName(L.bust.owner.name)}</span><Stamp tone="ink" delay={1700} angle={7}>Bust</Stamp></figure> : null}
          </div>
        </Scene>
      );
    case "types":
      return (
        <Scene type="l-types" title={`${L.archetypes.length} managers, one card each.`} body="Open your own wrap to find out why you got yours." note="The whole deck">
          <div className="w-deck">
            {L.archetypes.map((a, i) => (
              <div key={a.owner_id} className="w-mini-card" style={{ ...delay(300 + i * 120), ...themeStyle(themeFor(payload.owners[a.owner_id]?.theme)) }}>
                <Emblem kind={a.key} />
                <b>{ARCHETYPES[a.key]?.label ?? a.key}</b>
                <span>{shortName(a.name, L.archetypes.map((x) => x.name))}</span>
              </div>
            ))}
          </div>
        </Scene>
      );
    case "outro":
      return (
        <section className="w-scene w-scene-l-outro">
          <Words title="Now open yours." body="Every owner has their own wrap." note="Pick one" />
          <nav className="w-owner-grid" aria-label="Owner wraps" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
            {payload.order.map((id) => {
              const o = payload.owners[id];
              return (
                <Link key={id} to={`/wrapped/${id}`} className="w-owner-chip" style={themeStyle(themeFor(o.theme))}>
                  <b>{shortName(o.name, payload.order.map((x) => payload.owners[x].name))}</b><span>{o.team_name}</span>
                </Link>
              );
            })}
          </nav>
        </section>
      );
  }
}
