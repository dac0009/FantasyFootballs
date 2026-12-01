import { Band } from "../components/primitives";
import { EditableText } from "../components/Editorial";
import { RecordsHub } from "../components/RecordsHub";
import { METRICS } from "../lib/metricDefinitions";
import { generatedAt } from "../lib/format";
import type { Meta } from "../lib/types";

/**
 * Every custom metric is defined here with its formula and its limitations.
 * This page exists so that no number anywhere on the site is unexplained.
 */
export default function Glossary({ meta }: { meta: Meta }) {
  const order = [
    "career_atlas",
    "winning_margin",
    "weekly_scoring",
    "playoff_scenarios",
    "rivalry_history",
    "playoff_odds",
    "win_probability",
    "playoff_swing",
    "all_play",
    "vs_average",
    "expected_wins",
    "schedule_luck",
    "sos_z",
    "sos_points",
    "consistency",
    "dominance",
    "bad_beat_index",
    "fortunate_win_index",
    "manager_efficiency",
    "bench_regret",
    "game_of_week",
    "trade_value",
  ];

  return (
    <div className="shell" style={{ paddingTop: "2.2rem" }}>
      <h1 style={{ fontSize: "clamp(1.9rem, 5vw, 2.8rem)" }}><EditableText id="glossary.title" fallback="Glossary" /></h1>
      <p className="prose-narrow" style={{ marginTop: "0.6rem" }}>
        <EditableText id="glossary.intro" fallback="League records and baseline estimates come from published ESPN data processed by the Python pipeline. The Playoff Race runs extra simulations in your browser when you rig future games; those scenarios never alter the official results." />
      </p>
      <RecordsHub />

      <Band title="Ground rules" id="ground-rules" />
      <div className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        <ul style={{ paddingLeft: "1.2rem", display: "grid", gap: "0.55rem" }}>
          <li>
            <strong>Owners, not team names.</strong> Team names change almost every season. Career
            and all-time records aggregate by the person who managed the team, using ESPN's member
            account as the identity. Historical pages always show the team name that existed in
            that season.
          </li>
          <li>
            <strong>Only completed games count.</strong> A scheduled future matchup is displayed
            but never included in a record, average or standing.
          </li>
          <li>
            <strong>Regular season is the default.</strong> Records, rate statistics and all-play
            cover the regular season unless a page says otherwise, because mixing a consolation
            ladder into a career win percentage produces a number nobody can interpret. Playoff and
            consolation games are separated and can be viewed on their own.
          </li>
          <li>
            <strong>A tie counts as half a win</strong> in every win percentage.
          </li>
          <li>
            <strong>Standard deviation is the sample kind</strong> (dividing by n&minus;1). A team
            with a single game shows no standard deviation rather than zero, which would wrongly
            suggest perfect consistency.
          </li>
          <li>
            <strong>Season lengths differ.</strong> The league has changed size and schedule length
            over the years, so counting records such as "most wins in a season" show the number of
            games alongside them.
          </li>
          <li>
            <strong>Playoff byes are not games.</strong> They appear in the bracket and are
            excluded from every statistic.
          </li>
        </ul>
      </div>

      <Band title="Metric definitions" note="Formula and limitations for each" />
      <dl style={{ margin: "0.9rem 0 0" }}>
        {order
          .filter((key) => METRICS[key])
          .map((key) => {
            const metric = METRICS[key];
            return (
              <div key={key} id={key.replace(/_/g, "-")} className="metric-row">
                <dt>{metric.label}</dt>
                <dd>
                  <p style={{ margin: 0 }}>{metric.short}</p>
                  {metric.formula ? (
                    <p className="metric-formula">
                      <span>Formula</span> {metric.formula}
                    </p>
                  ) : null}
                  {metric.limitation ? (
                    <p className="metric-limitation">
                      <span>Limitation</span> {metric.limitation}
                    </p>
                  ) : null}
                </dd>
              </div>
            );
          })}
      </dl>

      <Band title="Playoff odds" id="playoff-odds" />
      <div className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        <p>
          The rest of the regular season is played out 5,000 times. In each run, every remaining
          game is decided by drawing a score for both teams from a normal distribution: the team's
          average so far, pulled toward the league average in proportion to how few games it has
          played, with a standard deviation pooled across the whole league (a single team's spread
          over four games is too noisy to trust). Final standings rank by wins, then points. The
          top six make the bracket and the top two get byes, matching the league's settings.
        </p>
        <p>
          The "win / lose" column re-runs the simulation twice with this week's game forced each
          way. The gap between the two is how much the game matters to that team, and the week's
          games are ordered by the sum of that gap for both sides.
        </p>
        <p>
          <strong>What it assumes:</strong> that every team keeps scoring the way it has. It
          knows nothing about injuries, bye weeks, trades or lineup changes, and it does not know
          ESPN's exact tiebreaker. Early in the season it deliberately leans toward the league
          average, so September odds cluster near six-in-twelve and sharpen as games are played.
          Treat 70% as "likely", not "certain".
        </p>
      </div>

      <Band title="Game of the Week" id="game-of-the-week" />
      <div className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        <p>
          Every scheduled matchup in the next unplayed week is ranked using playoff impact (45%),
          current-season all-play performance (30%), and estimated competitiveness (25%).
          Playoff impact is the combined change in both teams’ qualification chances if they win
          rather than lose. All-play performance measures how often a team's weekly score would
          beat the rest of the league. Rivalry history is excluded. The weights rank games;
          they are not win probabilities.
        </p>
        <p>
          <strong>ESPN projections are not used.</strong> ESPN exposes projected team totals only
          while a week is live, and never for a future week or historically. Rather than invent
          one, matchup win estimates come from each team’s scoring model, with early-season
          averages pulled toward the league mean.
        </p>
      </div>

      <Band title="Trade Analyzer" id="trade-analyzer" />
      <div className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        <p>
          A commissioner-beta tool that scores a proposed trade for each team, live in the
          browser. A player's value to a specific team is his shrunk average weekly ESPN
          projection, adjusted by four multipliers: how reliably he has beaten his own projection
          across this league's eight recorded seasons (the signal almost no other tool has),
          a short-term recent-form trend, how badly the receiving team needs his position, and
          how much is riding on that team's remaining season. Each team's score is the value of
          what it receives minus the value of what it gives up — valued to that team, not to a
          neutral observer, so the two sides of a trade are not required to agree.
        </p>
        <p>
          <strong>What it does not do.</strong> It has no opponent or NFL-schedule data, so the
          "recent form" multiplier is a labeled approximation — the player's own last three games,
          not a schedule-adjusted forecast. "Need fit" measures what a team has actually scored at
          a position this season, not what is realistically available on the trade market.
          "Leverage" is a frozen snapshot of the current playoff odds, not re-simulated for the
          hypothetical world after the trade. Every shrinkage and clamp constant is a deliberate,
          documented choice (see <code>pipeline/trade_value.py</code>), not a fitted parameter.
        </p>
        <p>
          This is a UI access gate for the beta, not a security boundary — the roster data behind
          it is already public in this site's data files.
        </p>
      </div>

      <Band title="Where the data comes from" />
      <div className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        <p>
          Results, standings and owner identity come from ESPN's fantasy API and are reliable for
          every season this league has played. Lineup-level data, drafts and transactions are less
          consistent: ESPN does not serve them uniformly for older seasons. Where something could
          not be retrieved it is recorded as a limitation rather than estimated, and the affected
          pages say so instead of showing a blank.
        </p>
        {meta.limitations.length ? (
          <>
            <p style={{ marginBottom: "0.4rem" }}>
              <strong>Known gaps in the current dataset:</strong>
            </p>
            <ul style={{ paddingLeft: "1.2rem", display: "grid", gap: "0.35rem" }}>
              {meta.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>No data gaps were recorded in the most recent refresh.</p>
        )}
      </div>

      <Band title="This dataset" />
      <dl className="facts">
        <div>
          <dt>Source</dt>
          <dd>{meta.source === "espn" ? "ESPN Fantasy Football API" : "Generated sample league"}</dd>
        </div>
        <div>
          <dt>Last refreshed</dt>
          <dd>{generatedAt(meta.generated_at, meta.league.timezone)}</dd>
        </div>
        <div>
          <dt>Seasons</dt>
          <dd>
            {meta.seasons[0]}&ndash;{meta.seasons[meta.seasons.length - 1]}
          </dd>
        </div>
        <div>
          <dt>Pipeline version</dt>
          <dd>
            {meta.pipeline_version} (schema {meta.schema_version})
          </dd>
        </div>
        {Object.entries(meta.counts).map(([key, value]) => (
          <div key={key}>
            <dt>{key.replace(/_/g, " ")}</dt>
            <dd>{value.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>

      <Band title="Privacy" />
      <p className="prose-narrow" style={{ marginTop: "0.8rem" }}>
        ESPN identifies league members by an account GUID, which is the same value as an ESPN
        session identifier. It is never published here. The datasets behind this site carry only a
        one-way hash of it, so owner history stays linked across seasons without exposing anyone's
        ESPN account. No ESPN credentials are ever sent to your browser; the site is static files
        only.
      </p>

      <style>{`
        .metric-row {
          display: grid; gap: 0.3rem 1.5rem; padding: 0.95rem 0;
          border-bottom: 1px solid var(--color-line-soft); scroll-margin-top: 4.5rem;
        }
        @media (min-width: 820px) { .metric-row { grid-template-columns: 13rem 1fr; } }
        .metric-row dt {
          font-family: var(--font-display); font-weight: 600; font-size: 0.98rem;
        }
        .metric-row dd { margin: 0; color: var(--color-mid); font-size: 0.89rem; line-height: 1.6; }
        .metric-formula, .metric-limitation { margin: 0.4rem 0 0; font-size: 0.85rem; }
        .metric-formula span, .metric-limitation span {
          color: var(--color-low); margin-right: 0.4rem;
        }
        .metric-formula { color: var(--color-hi); }
        .metric-limitation { color: var(--color-low); }
        .facts { display: grid; gap: 0; margin: 0.9rem 0 0; }
        @media (min-width: 680px) { .facts { grid-template-columns: 1fr 1fr; gap: 0 2.5rem; } }
        .facts > div {
          display: flex; justify-content: space-between; gap: 1rem;
          padding: 0.42rem 0; border-bottom: 1px solid var(--color-line-soft);
          font-size: 0.86rem;
        }
        .facts dt { color: var(--color-low); }
        .facts dd { margin: 0; }
      `}</style>
    </div>
  );
}
