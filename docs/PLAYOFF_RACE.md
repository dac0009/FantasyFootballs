# The Race to the Playoffs (`/playoff-race`)

An animated, cartoon-race view of the current season's playoff picture. It is a separate,
lazy-loaded page: nothing it adds is downloaded unless someone opens it, and its styles are scoped
under `.pr-root` so no other page changes.

## Where the code lives

```
web/src/features/playoffRace/
  PlayoffRace.tsx      page: data loading, state, sections
  useRaceModel.ts      builds everything the page shows from current.json + matchups.json
  raceEngine.ts        standings, seeding, clinch/elimination proofs, events, stock index (pure, tested)
  explain.ts           turns the proof into sentences ("a loss eliminates them")
  Track.tsx            the SVG racetrack and odds drag strip, camera and animation
  vehicles.tsx         the 12 original vehicles (keyed by owner_id, generic car for anyone else)
  Telemetry.tsx        race-control cards and the pit-crew report
  Junkyard.tsx         eliminated / long shot / clinched
  DangerousTurns.tsx   highest-leverage upcoming games
  ScenarioMachine.tsx  pick results, watch odds and certainties change
  StockExchange.tsx    week-by-week scoring index (Recharts)
  copy.ts              every joke, kept apart from the numbers
web/tests/playoffRace.test.mjs
```

It reads only files the pipeline already publishes (`current.json`, `matchups.json`,
`owners.json`). No pipeline, ESPN or data change.

## How each number is derived and labelled

| On the page | Source | Label used |
|---|---|---|
| Standings race positions | Rebuilt per week from completed games. One road marker per win (ties = half). | "Standings race" |
| Seed order and tiebreaks | Division leaders take seeds 1–2, then record; ties by head-to-head among the tied teams, then division record (same-division ties), then points for. Reproduces ESPN's 2026 seeds exactly (tested). Not verified for older seasons, so the page only covers the current one. | "Seed", "H2H edge", "Points edge" |
| Divisions | Not in ESPN's public payload; inferred from the schedule (division rivals meet twice). Only accepted when the twice-met pairs form equal, complete groups; otherwise the page runs without divisions. | — |
| Playoff and bye odds | The shared simulator in `lib/playoffScenario.ts` (same model, seed and 3,000 runs as the Playoff explorer), called with the league's division and head-to-head rules. | "x% in 3,000 simulations" |
| Clinched / eliminated | Exact: every win/loss combination of the remaining games (≤ 20 undecided games; 262,144 with three weeks left). Ties on wins are assumed to go against a team for a clinch and in its favour for an elimination, because future points are unknown. With more games left, a simpler bound that is also never wrong. | "Clinched", "Eliminated" only when proven; otherwise "Racing", "Long shot" (< 10% in sims) or "Virtually in" (≥ 99.5% but not proven) |
| Historical odds | Not available: the odds were never saved week by week. Replays show standings only, and the odds view is locked to the latest week. | Stated in the mode note |
| Highlight reel / race log | Facts from game results: season-high scores, biggest margins, games decided by < 5, upsets (winner entered two or more wins behind), losses with a top-three score, wins with a bottom-three score, seed changes, line crossings, proofs. | Fact sentence; the joke is a separate prefix |
| Stock price | `100 × team points so far ÷ league-average points so far`. 100 = average. The page's own index, not an official stat. | Defined under the chart |

Two things worth knowing:

* **Self-check.** Every load compares the rebuilt seeds with ESPN's published `playoff_seed`. If
  they disagree (a rule we haven't seen yet), the page stops calling anyone clinched or eliminated
  and says so. This is how the division-record tiebreak was found after Week 12.
* **A tied game** is not enumerated. When every current win total is whole (true unless a game has
  been tied this season) a tie can't change any verdict; this is checked by brute force in the
  tests. If a tie is ever on the books, the page falls back to the simple bound.

## Tests

`web/tests/playoffRace.test.mjs` checks, among other things: the exact verdicts against a brute
force over every result *and* every possible points ordering on random leagues (with and without
divisions); that ties never break a verdict; that the quick bound never contradicts the exact
answer; that path sentences agree with re-running with the result forced; that the 2026 seeds
match ESPN's; that replay snapshots add up; and that the stock index averages exactly 100.
