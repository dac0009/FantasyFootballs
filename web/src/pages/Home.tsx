import { EditableText, EditableSection, useEditorial } from "../components/Editorial";
import { ScoreRanking } from "../components/charts/ScoreRanking";
import { Link } from "react-router-dom";
import { LeagueAverageTable } from "../components/LeagueAverageTable";
import { GameOfWeekPanel } from "../components/GameOfWeekPanel";
import { MatchupPreviewCard, PreviewLegend } from "../components/MatchupPreview";
import { PosterHero } from "../components/PosterHero";
import { Scoreboard } from "../components/Scoreboard";
import { ShareButton } from "../components/ShareButton";
import { Band, Empty, ErrorState, Figure, Loading, OwnerLink, WeekLink } from "../components/primitives";
import { Vehicle } from "../features/playoffRace/vehicles";
import { cleanName } from "../features/playoffRace/copy";
import { useCurrent, useGameOfWeek, useSeason } from "../lib/data";
import { bracketHeadline, buildFullBracket, postseasonRound } from "../lib/bracket.mjs";
import { PlayoffStage } from "../features/playoffs/PlayoffStage";
import { titleGame } from "../lib/titleFight.mjs";
import { points } from "../lib/format";
import { bySeason, coverSrc, mergeIssues, storedIssues, useIssues, weekLabel } from "../lib/recaps";
import type { CurrentPayload, Meta } from "../lib/types";
import { useMemo } from "react";

/**
 * The homepage answers, in order: where do I stand, what happens this week,
 * what just happened. No generated prose -- the numbers carry it.
 */
export default function Home({ meta }: { meta: Meta }) {
  const current = useCurrent();
  const gotw = useGameOfWeek();

  if (current.state === "loading") return <div className="shell"><Loading what="this week" /></div>;
  if (current.state === "error") return <div className="shell"><ErrorState error={current.error} what="This week" /></div>;

  const data = current.data;
  const week = data.week;
  const picture = data.playoff_picture;
  const previews = picture?.previews ?? [];
  const pick = gotw.state === "ready" && gotw.data ? gotw.data : null;
  const siteUrl = typeof window !== "undefined" ? window.location.origin + import.meta.env.BASE_URL : "";
  // Once the regular season is over, the bracket replaces the playoff race.
  const postseason = !!data.regular_season_weeks && (data.latest_completed_week ?? 0) >= data.regular_season_weeks;
  const roundOf = (w: number | null | undefined) => postseasonRound(w, data.regular_season_weeks, data.playoff_team_count ?? 6);
  const lastRound = roundOf(data.latest_completed_week);
  const nextRound = roundOf(data.upcoming_week);
  const the = (round: string) => (round === "Round 1" ? "Round 1" : `the ${round.toLowerCase()}`);
  const playoffHeadline = !postseason ? null
    : nextRound ? `${lastRound ? the(lastRound) : "The regular season"} ${lastRound === "Semifinals" ? "are" : "is"} in the books — ${the(nextRound)} ${nextRound === "Semifinals" ? "are" : "is"} next`
    : `The ${data.season} season is in the books`;
  const headline = playoffHeadline
    ? playoffHeadline.charAt(0).toUpperCase() + playoffHeadline.slice(1)
    : week ? `Week ${week.week} is in the books${data.upcoming_week ? ` — week ${data.upcoming_week} next` : ""}` : "Preseason";

  const standingsSection = (
    data.latest_completed_week && data.standings.length ? (
        <EditableSection id="section.home.leagueavg">
          <Band
            title={<>{data.season} <EditableText id="home.leagueavg.title" fallback="league-average standings" /></>}
            note={<>{postseason ? "Final regular season" : `After week ${data.latest_completed_week}`} · <EditableText id="home.leagueavg.note" fallback="League record + record vs the weekly league average" /></>}
          />
          <div style={{ marginTop: "0.6rem" }}>
            <LeagueAverageTable rows={data.standings} />
          </div>
          <p style={{ fontSize: "0.82rem", marginTop: "0.5rem" }}>
            <Link to="/season" className="link-quiet">All {data.season} standings and stats →</Link>
          </p>
        </EditableSection>
      ) : null
  );

  const hero = (
    <PosterHero
      kicker={postseason
        ? <><b>{data.upcoming_week ? `Week ${data.upcoming_week}` : "Final"}</b>The {data.season} playoffs · {meta.league.name}</>
        : <><b>{week ? `Week ${week.week}` : "Preseason"}</b>The {data.season} season · {meta.league.name}</>}
      title={<EditableText id="home.headline" fallback={headline} />}
    >
      <EditableText id="home.intro" fallback="" as="p" className="poster-deck" />
      <div className="poster-actions">
        {postseason
          ? <Link to="/playoffs" className="pill pill-hot"><EditableText id="home.cta.bracket" fallback="See the bracket →" /></Link>
          : <Link to="/playoff-race" className="pill pill-hot"><EditableText id="home.cta.race" fallback="Watch the Playoff Race →" /></Link>}
        <ShareButton title={`${meta.league.name} \u2014 Week ${week?.week ?? ""}`} text={shareText(data, meta)} url={siteUrl} />
      </div>
    </PosterHero>
  );

  return (
    <div className="shell">
      {postseason ? (
        <PlayoffFront data={data} meta={meta} pick={pick?.pick?.matchup_id ?? null} fallback={hero}
          share={(text) => <ShareButton title={`${meta.league.name} \u2014 the ${data.season} playoffs`} text={text ?? shareText(data, meta)} url={siteUrl} />} />
      ) : hero}

      <EditableText id="home.announcement" fallback="" as="div" className="home-bulletin" />

      {postseason ? (
        <Link to="/wrapped" className="wrapped-teaser">
          <b>FFBFFL Wrapped {data.season}</b>
          <span>Your regular season, played back. One for the league, one for every owner.</span>
          <i aria-hidden="true" />
        </Link>
      ) : null}

      {!postseason ? (
        <div className="home-columns">
          <EditableSection id="section.home.playoffs">
            <RaceTeaser data={data} />
          </EditableSection>
          <EditableSection id="section.home.recap">
            <LatestRecap />
          </EditableSection>
        </div>
      ) : null}

      {!postseason ? standingsSection : null}

      {!postseason && (previews.length || pick) ? (
        <EditableSection id="section.home.previews">
          <Band
            title={<>Week {picture?.next_week ?? pick?.week ?? data.upcoming_week} <EditableText id="home.previews.title" fallback="preview" /></>}
            note={previews.length ? <EditableText id="home.previews.note" fallback="Ordered by how much each game moves the playoff picture" /> : undefined}
          />
          <div className="home-split" style={{ marginTop: "0.4rem" }}>
            {previews.length ? (
              <div>
                {previews.map((preview) => (
                  <MatchupPreviewCard key={preview.matchup_id} preview={preview} />
                ))}
                <PreviewLegend />
              </div>
            ) : null}
            {pick ? <GameOfWeekPanel data={pick} /> : null}
          </div>
        </EditableSection>
      ) : null}

      {week ? (
        <EditableSection id="section.home.results">
          <Band
            title={<>{roundOf(week.week) ?? `Week ${week.week}`} <EditableText id="home.results.title" fallback="results" /></>}
            action={
              <p className="band-note">
                <WeekLink season={data.season} week={week.week}>
                  <EditableText id="home.results.link" fallback="Full breakdown and player highlights" />
                </WeekLink>
              </p>
            }
          />
          <div className="home-figures">
            <Figure value={points(week.summary.high?.score, 1)} size="1.9rem"
              label={<>High, <OwnerLink ownerId={week.summary.high?.owner_id}>{week.summary.high?.team_name}</OwnerLink></>} />
            <Figure value={points(week.summary.low?.score, 1)} size="1.9rem"
              label={<>Low, <OwnerLink ownerId={week.summary.low?.owner_id}>{week.summary.low?.team_name}</OwnerLink></>} />
            <Figure value={points(week.summary.league_mean, 1)} label="League average" size="1.9rem" />
            <Figure value={points(week.summary.closest_game?.margin, 2)} label="Closest margin" size="1.9rem" />
          </div>
          <ScoreRanking rows={week.matchups.filter(m=>m.completed && !m.is_bye).flatMap(m=>[
            {id:m.home_owner_id!,name:m.home_team_name ?? "Home",score:m.home_score ?? 0},
            {id:m.away_owner_id!,name:m.away_team_name ?? "Away",score:m.away_score ?? 0}
          ])} mean={week.summary.league_mean ?? 0} caption={`Week ${week.week} scoring, highest to lowest`} />
          <div style={{ marginTop: "0.6rem" }}>
            <Scoreboard matchups={week.matchups} showType />
          </div>
        </EditableSection>
      ) : (
        <Empty>
          No completed games yet this season. The{" "}
          <Link to="/seasons" className="link-quiet">archive</Link>{" "}
          has every result since {meta.seasons[0]}.
        </Empty>
      )}

      {postseason ? (
        <>
          <EditableSection id="section.home.recap">
            <LatestRecap />
          </EditableSection>
          {standingsSection}
        </>
      ) : null}

      {data.milestones.length ? (
        <EditableSection id="section.home.milestones">
          <Band title={<EditableText id="site.home.6a2e3939ab" fallback="Into the record book"/>}  note={<EditableText id="site.home.bca763cdb7" fallback="All-time lists this week's results entered"/>}  />
          <ul className="home-milestones">
            {data.milestones.map((milestone, index) => (
              <li key={`${milestone.kind}-${index}`}>
                <span className="home-milestone-rank">#{milestone.rank}</span>
                <span>
                  <Link to={milestone.record_id ? `/records#${milestone.record_id}` : "/records"} className="link-quiet">
                    {milestone.headline}
                  </Link>
                  <span className="home-milestone-detail">{milestone.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        </EditableSection>
      ) : null}

      <style>{`
        .home-bulletin {
          display: block; background: var(--ink); color: var(--paper-light); border: 3px solid var(--ink);
          box-shadow: 4px 4px 0 var(--red); padding: 1rem 1.2rem 1rem 1.2rem; margin: 0 0 1.6rem;
          white-space: pre-line; font-size: .95rem; position: relative;
        }
        .home-bulletin::before {
          content: "Bulletin"; display: block; font: 400 1.25rem/1 var(--font-poster); text-transform: uppercase;
          color: var(--mustard); letter-spacing: .04em; margin-bottom: .55rem;
        }
        .home-columns { display: grid; gap: 1.4rem; align-items: start; }
        @media (min-width: 900px) { .home-columns { grid-template-columns: 1.35fr 1fr; } }
        .home-figures {
          display: grid; grid-template-columns: repeat(2, 1fr); gap: 1rem; margin-top: 1rem; padding-bottom: 1rem;
        }
        .home-figures > * { background: var(--paper-light); border: 3px solid var(--ink); box-shadow: 3px 3px 0 var(--ink); padding: .7rem .8rem; }
        @media (min-width: 760px) { .home-figures { grid-template-columns: repeat(4, 1fr); } }
        .home-split { display: grid; gap: 1.6rem; margin-top: 1rem; }
        @media (min-width: 1000px) { .home-split { grid-template-columns: 1.25fr 1fr; align-items: start; gap: 2.4rem; } }
        .home-milestones { list-style: none; padding: 0; margin: .8rem 0 0; display: grid; gap: .7rem; }
        .home-milestones li { display: grid; grid-template-columns: 3rem 1fr; gap: .8rem; align-items: baseline; }
        .home-milestone-rank { font: 400 1.4rem/1 var(--font-poster); color: var(--red); }
        .home-milestone-detail { color: var(--ink-faint); display: block; font-size: .84rem; }
        .race-teaser, .playoff-teaser { padding: 0; overflow: hidden; }
        .playoff-teaser { margin: 1.2rem 0; }
        .playoff-teaser .race-teaser-head small { color: #c8bfa9; font-size: .8rem; font-weight: 600; }
        .playoff-teaser-board { padding: .4rem 1rem 1rem; }
        .race-teaser-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: .9rem 1rem .6rem; }
        .race-teaser-head h2 { font: 400 1.6rem/1 var(--font-poster); text-transform: uppercase; color: var(--mustard); transform: skewX(-6deg); margin: 0; }
        .race-teaser ol { list-style: none; margin: 0; padding: 0 1rem .6rem; }
        .race-teaser li { display: grid; grid-template-columns: 1.6rem 64px 1fr auto; gap: .6rem; align-items: center; padding: .28rem 0; border-bottom: 1px solid #ffffff1f; font-size: .86rem; }
        .race-teaser li.is-cut { border-bottom: 3px dashed var(--mustard); }
        .race-teaser li b { font: 400 1.1rem/1 var(--font-poster); color: var(--mustard); }
        .race-teaser li svg { width: 64px; height: 36px; }
        .race-teaser li a { color: var(--paper-light); text-decoration: none; font-weight: 600; }
        .race-teaser li a:hover { color: var(--mustard); }
        .race-teaser li small { color: #c8bfa9; font-variant-numeric: tabular-nums; }
        .race-teaser-foot { display: flex; justify-content: space-between; align-items: center; gap: .8rem; padding: .7rem 1rem .9rem; background: #ffffff0d; font-size: .76rem; color: #c8bfa9; flex-wrap: wrap; }
        .recap-teaser { display: grid; gap: .8rem; }
        .recap-teaser-cover { display: block; border: 3px solid var(--ink); background: var(--ink); aspect-ratio: 8.5 / 11; max-height: 280px; overflow: hidden; }
        .recap-teaser-cover img { width: 100%; height: 100%; object-fit: cover; object-position: top; display: block; }
        .recap-teaser-cover span { display: grid; place-items: center; height: 100%; min-height: 160px; color: var(--mustard); font: 400 2rem var(--font-poster); text-transform: uppercase; }
        .recap-teaser h2 { font-size: 1.5rem; margin: 0; }
        .recap-teaser p { margin: 0; color: var(--ink-soft); font-size: .9rem; }
        @media (min-width: 560px) and (max-width: 899px) { .recap-teaser { grid-template-columns: 180px 1fr; align-items: start; } }
      `}</style>
    </div>
  );
}

/** The playoffs as the front page. Loads the season file only once they're on. */
function PlayoffFront({ data, meta, pick, fallback, share }: {
  data: CurrentPayload; meta: Meta; pick: string | null; fallback: React.ReactNode; share: (text: string | null) => React.ReactNode;
}) {
  const payload = useSeason(data.season);
  const season = payload.state === "ready" ? payload.data : null;
  const bracket = useMemo(() => (season ? buildFullBracket(season) : null), [season]);
  if (!season || !bracket) return <>{fallback}</>;
  const round = bracket.currentRound;
  // In championship week, share the title game instead of last week's scores.
  const final = titleGame(bracket);
  const finalText = !final ? null
    : bracket.champion ? `${meta.league.name} ${data.season} champion: ${bracket.champion.team_name}\n${final.top.team_name} ${points(final.top.score, 2)}, ${final.bottom.team_name} ${points(final.bottom.score, 2)}`
    : `${meta.league.name} ${data.season} championship, week ${final.week}\n${final.top.team_name} (${final.top.seed}) vs ${final.bottom.team_name} (${final.bottom.seed})`;
  return (
    <PlayoffStage
      bracket={bracket}
      season={season}
      pickMatchupId={pick}
      kicker={<><b>{bracket.champion ? "Final" : `Week ${bracket.currentWeek}`}</b>The {data.season} playoffs{round ? ` · ${round}` : ""} · {meta.league.name}</>}
      title={<EditableText id="home.playoffs.headline" fallback={bracketHeadline(bracket) ?? "The playoffs"} />}
      deck={<EditableText id="home.playoffs.intro" fallback="" as="p" className="poster-deck" />}
      actions={<>
        <Link to="/playoffs" className="pill pill-hot"><EditableText id="home.cta.fullbracket" fallback="Every game, week by week →" /></Link>
        {share(finalText)}
      </>}
    />
  );
}

/** The playoff race at a glance: ESPN's current seeds, with the line drawn. */
function RaceTeaser({ data }: { data: CurrentPayload }) {
  const rows = [...data.standings].filter(s => s.playoff_seed != null).sort((a, b) => (a.playoff_seed ?? 99) - (b.playoff_seed ?? 99));
  const cut = data.playoff_picture?.playoff_teams ?? data.playoff_team_count ?? 6;
  if (!rows.length) return null;
  return (
    <section className="poster-card poster-card-dark race-teaser" aria-labelledby="home-race">
      <div className="race-teaser-head">
        <h2 id="home-race"><EditableText id="home.race.title" fallback="The Race to the Playoffs" /></h2>
        <span className="section-kicker">Seeds · after week {data.latest_completed_week}</span>
      </div>
      <ol>
        {rows.slice(0, cut + 2).map(s => (
          <li key={s.owner_id} className={s.playoff_seed === cut ? "is-cut" : ""}>
            <b>{s.playoff_seed}</b>
            <svg viewBox="-66 -70 132 76" aria-hidden="true"><Vehicle ownerId={s.owner_id} /></svg>
            <Link to={`/owners/${s.owner_id}`}>{cleanName(s.team_name)}</Link>
            <small>{s.record}</small>
          </li>
        ))}
      </ol>
      <div className="race-teaser-foot">
        <span><EditableText id="home.race.note" fallback="Dashed line = the playoff cut. Replay the season, see who's mathematically done, and rig the rest of the schedule." /></span>
        <Link to="/playoff-race" className="pill pill-hot">Enter the race →</Link>
      </div>
    </section>
  );
}

/** The newest issue of the league magazine. */
function LatestRecap() {
  const manifest = useIssues();
  const { documents } = useEditorial();
  const stored = storedIssues(documents);
  const issues = mergeIssues(manifest.state === "ready" ? manifest.data : [], stored);
  const latest = bySeason(issues)[0]?.issues[0];
  return (
    <section className="poster-card recap-teaser" aria-labelledby="home-recap">
      <p className="section-kicker" style={{ margin: 0 }}><EditableText id="home.recap.kicker" fallback="Latest recap" /></p>
      {latest ? (
        <>
          <Link to={`/recaps/${latest.slug}`} className="recap-teaser-cover" aria-hidden="true" tabIndex={-1}>
            {coverSrc(latest) ? <img src={coverSrc(latest)!} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span>{weekLabel(latest)}</span>}
          </Link>
          <div style={{ display: "grid", gap: ".5rem" }}>
            <h2 id="home-recap"><Link to={`/recaps/${latest.slug}`} className="link-quiet">{latest.title || weekLabel(latest)}</Link></h2>
            <p>{latest.season} · {weekLabel(latest)}{latest.dek ? ` · ${latest.dek}` : ""}</p>
            <p><Link to="/recaps" className="link-quiet"><EditableText id="home.recap.all" fallback="Every issue in the archive →" /></Link></p>
          </div>
        </>
      ) : (
        <p id="home-recap">{manifest.state === "loading" ? "Loading the latest issue…" : <><EditableText id="home.recap.none" fallback="No recaps posted yet." /> <Link to="/recaps" className="link-quiet">Recap archive →</Link></>}</p>
      )}
    </section>
  );
}

/** Plain-text summary for the share sheet: facts only, one per line. */
function shareText(data: CurrentPayload, meta: Meta): string {
  const lines: string[] = [];
  const week = data.week;
  if (week) {
    lines.push(`${meta.league.name} \u2014 Week ${week.week}`);
    if (week.summary.high) lines.push(`High: ${week.summary.high.team_name} ${points(week.summary.high.score, 1)}`);
    if (week.summary.low) lines.push(`Low: ${week.summary.low.team_name} ${points(week.summary.low.score, 1)}`);
    if (week.summary.closest_game) {
      const g = week.summary.closest_game;
      lines.push(`Closest: ${g.away_team_name} ${points(g.away_score, 1)} at ${g.home_team_name} ${points(g.home_score, 1)}`);
    }
  }
  const picture = data.playoff_picture;
  if (picture) {
    const cut = picture.playoff_teams;
    const inside = picture.teams.slice(0, cut).map((t) => `${t.team_name} ${Math.round(t.playoff_pct * 100)}%`);
    lines.push(`Playoff line: ${inside.join(", ")}`);
    const bubble = picture.teams.slice(cut, cut + 2).map((t) => `${t.team_name} ${Math.round(t.playoff_pct * 100)}%`);
    if (bubble.length) lines.push(`Chasing: ${bubble.join(", ")}`);
    if (picture.previews[0]) {
      const p = picture.previews[0];
      lines.push(
        `Biggest game week ${p.week}: ${p.away_team_name} (${Math.round(p.away_win_pct * 100)}%) at ${p.home_team_name} (${Math.round(p.home_win_pct * 100)}%)`,
      );
    }
  }
  return lines.join("\n");
}
