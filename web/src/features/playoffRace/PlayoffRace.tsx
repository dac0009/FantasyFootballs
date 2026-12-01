import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ErrorState, Loading } from "../../components/primitives";
import { useCurrent, useMatchups, useOwnerIndex } from "../../lib/data";
import type { CurrentPayload, Matchup, OwnerIndexRow } from "../../lib/types";
import type { Picks } from "../../lib/playoffScenario";
import { RaceTrack, type TrackCar } from "./Track";
import { PitReport, TelemetryCards } from "./Telemetry";
import { Junkyard } from "./Junkyard";
import { DangerousTurns } from "./DangerousTurns";
import { ScenarioMachine } from "./ScenarioMachine";
import StockExchange from "./StockExchange";
import { eventCall } from "./copy";
import { recordOf, type RaceEvent } from "./raceEngine";
import { pct, scenarioOdds, SIMULATIONS, useRaceModel, type RaceModel } from "./useRaceModel";
import { EditableText } from "../../components/Editorial";
import "./playoffRace.css";

function usePrefersReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.(query).matches);
  useEffect(() => {
    const mq = window.matchMedia?.(query);
    if (!mq) return;
    const on = () => setReduced(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return reduced;
}

export default function PlayoffRace() {
  const current = useCurrent(), schedule = useMatchups(), owners = useOwnerIndex();
  useEffect(() => {
    const before = document.title;
    document.title = "The Race to the Playoffs · FFBFFL";
    return () => { document.title = before; };
  }, []);
  if (current.state === "error") return <div className="shell"><ErrorState error={current.error} what="Standings" /></div>;
  if (schedule.state === "error") return <div className="shell"><ErrorState error={schedule.error} what="Schedule" /></div>;
  if (current.state !== "ready" || schedule.state !== "ready" || owners.state === "loading") return <div className="shell"><Loading what="the race" /></div>;
  if (!current.data.standings.length) return <div className="shell"><p>No standings yet. The race starts after Week 1.</p></div>;
  return <Race current={current.data} matchups={schedule.data} owners={owners.state === "ready" ? owners.data : null} />;
}

function Race({ current, matchups, owners }: { current: CurrentPayload; matchups: Matchup[]; owners: OwnerIndexRow[] | null }) {
  const model = useRaceModel(current, matchups, owners);
  const systemCalm = usePrefersReducedMotion();
  const [motionPref, setMotionPref] = useState<"auto" | "on" | "off">("auto");
  const calm = motionPref === "off" || (motionPref === "auto" && systemCalm);
  const [week, setWeek] = useState(model.latestWeek);
  const [shownFrom, setShownFrom] = useState(Math.max(0, model.latestWeek - 1));
  const [mode, setMode] = useState<"standings" | "odds">("standings");
  const [playing, setPlaying] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(true);
  const [picks, setPicks] = useState<Picks>({});
  const bubbleTeam = model.snapshots[model.snapshots.length - 1].table[model.rules.playoffTeams - 1]?.ownerId ?? model.teams[0].ownerId;
  const [needsTeam, setNeedsTeam] = useState(bubbleTeam);
  const trackRef = useRef<HTMLDivElement>(null);

  const baseline = useMemo(() => new Map((model.baseline ?? []).map(r => [r.ownerId, r])), [model]);
  const scenario = useMemo(() => Object.keys(picks).length ? scenarioOdds(model, picks) : model.baseline, [model, picks]);
  const rigged = Object.keys(picks).length > 0;
  const hasOdds = !!model.baseline;

  const goWeek = useCallback((w: number) => {
    setShownFrom(week);
    setWeek(w);
    if (w !== model.latestWeek) setMode("standings");
  }, [week, model.latestWeek]);

  // Season playback.
  useEffect(() => {
    if (!playing) return;
    if (week >= model.latestWeek) { setPlaying(false); return; }
    const t = window.setTimeout(() => goWeek(week + 1), calm ? 700 : 1700);
    return () => window.clearTimeout(t);
  }, [playing, week, model.latestWeek, calm, goWeek]);

  const play = () => {
    if (playing) { setPlaying(false); return; }
    setMode("standings");
    if (week >= model.latestWeek) { setShownFrom(0); setWeek(0); }
    setPlaying(true);
  };

  const focus = useCallback((id: string) => {
    setFocusId(prev => (prev === id ? null : id));
    setNeedsTeam(id);
  }, []);
  const focusAndScroll = useCallback((id: string) => {
    setFocusId(id); setNeedsTeam(id);
    trackRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
  }, [calm]);

  const snap = model.snapshots[week], prev = model.snapshots[Math.max(0, Math.min(shownFrom, week - 1))];
  const showOdds = mode === "odds" && hasOdds && week === model.latestWeek;

  const cars: TrackCar[] = useMemo(() => {
    const P = model.rules.playoffTeams, byes = model.rules.byes;
    if (showOdds && scenario) {
      return scenario.map((r, lane) => {
        const row = snap.table.find(x => x.ownerId === r.ownerId)!;
        return {
          id: r.ownerId, tag: model.byId.get(r.ownerId)!.tag, seed: row.seed,
          label: `${model.byId.get(r.ownerId)!.name}: ${pct(r.odds)} playoff odds${rigged ? " in your alternate universe" : ""}`,
          target: { kind: "strip", p: r.odds, lane }, wrecked: model.current.verdicts[r.ownerId]?.playoff === "eliminated",
          result: null, moved: 0, zone: row.seed <= byes ? "bye" : row.seed <= P ? "in" : "out",
        } satisfies TrackCar;
      });
    }
    const clusters = new Map<number, string[]>();
    for (const row of snap.table) clusters.set(row.wins, [...(clusters.get(row.wins) ?? []), row.ownerId]);
    return snap.table.map(row => {
      const k = clusters.get(row.wins)!.indexOf(row.ownerId);
      const before = prev.table.find(x => x.ownerId === row.ownerId)!;
      const verdict = snap.verdicts[row.ownerId]?.playoff;
      return {
        id: row.ownerId, tag: model.byId.get(row.ownerId)!.tag, seed: row.seed,
        label: `${model.byId.get(row.ownerId)!.name}: seed ${row.seed}, ${recordOf(row)} after week ${week}${verdict === "eliminated" ? ", eliminated" : verdict === "clinched" ? ", clinched" : ""}`,
        target: { kind: "course", wins: row.wins, lane: [0, -40, 40][k % 3], back: k * 44, shoulder: verdict === "eliminated" },
        lift: (k % 3) * 24,
        wrecked: verdict === "eliminated", result: week > 0 ? row.lastResult : null,
        moved: week > 0 && week !== prev.week ? before.seed - row.seed : 0,
        zone: row.seed <= byes ? "bye" : row.seed <= P ? "in" : "out",
      } satisfies TrackCar;
    });
  }, [snap, prev, model, week, showOdds, scenario, rigged]);

  const oddsLabels = useMemo(() => showOdds && scenario ? scenario.map((r, lane) => ({
    id: r.ownerId, lane, name: model.byId.get(r.ownerId)!.name, value: pct(r.odds),
  })) : [], [showOdds, scenario, model]);

  const P = model.rules.playoffTeams;
  const bubble: [string, string] | null = !showOdds && snap.table.length > P ? [snap.table[P - 1].ownerId, snap.table[P].ownerId] : null;
  const weekEvents = mergeEvents(model, model.events.filter(e => e.week === week)).sort((a, b) => b.weight - a.weight).slice(0, 7);
  const headlines = pickHeadlines(mergeEvents(model, model.events.filter(e => e.weight >= 4)));
  const headlineWeeks = new Set(headlines.map(e => e.week));
  const caption = showOdds
    ? `Odds drag strip: each car sits at its chance of making the playoffs${rigged ? " in your alternate universe" : ""}, 0% at the start line to 100% at the finish.`
    : `Standings race after week ${week}: each car has driven one road marker per win. Cars on the same marker are lined up by the league's tiebreaks.`;

  return (
    <div className={`pr-root ${calm ? "pr-calm" : ""}`}>
      <TitleCard model={model} />

      <section className="pr-section pr-broadcast" aria-labelledby="pr-live" ref={trackRef}>
        <div className="pr-broadcast-bar">
          <h2 id="pr-live" className="pr-h2"><span className="pr-onair">On air</span> <EditableText id="race.track.title" fallback="The Live Playoff Racetrack" /></h2>
          <div className="pr-seg pr-mode" role="group" aria-label="Race mode">
            <button type="button" aria-pressed={mode === "standings"} onClick={() => setMode("standings")}>Standings race</button>
            <button type="button" aria-pressed={showOdds} disabled={!hasOdds} onClick={() => { setPlaying(false); setShownFrom(week); setWeek(model.latestWeek); setMode("odds"); }}>Playoff odds race</button>
          </div>
        </div>
        <p className="pr-mode-note">
          {showOdds ? <><b>Playoff odds race.</b> Position = estimated chance of a playoff spot from {SIMULATIONS.toLocaleString("en-US")} simulations of the rest of the season, using the league's division and head-to-head rules. Only exists for the latest week; the model was not saved week by week, so there are no historical odds to replay.{rigged ? <> <b className="pr-alt">Showing your alternate universe ({Object.keys(picks).length} rigged).</b></> : null}</>
            : <><b>Standings race.</b> Every win moves a car one marker down the road (ties count half). Same-marker cars are ordered by the league's rules: division leaders seeded first, then head-to-head, then division record, then points. Rebuilt from the game results, week by week.</>}
        </p>

        <div className="pr-stage">
          <RaceTrack cars={cars} mode={showOdds ? "odds" : "standings"} maxWins={model.regularSeasonWeeks} focusId={focusId}
            onFocus={focus} calm={calm} stepKey={`${mode}-${week}`} bubble={bubble} zoom={zoom} oddsLabels={oddsLabels} caption={caption} />
          <div className="pr-legend" aria-hidden="true">
            <span><i className="zone-bye" />Bye seeds 1–{model.rules.byes}</span>
            <span><i className="zone-in" />Playoff seeds {model.rules.byes + 1}–{P}</span>
            <span><i className="zone-out" />Outside the top {P}</span>
            {!showOdds ? <span><i className="bubble" />The bubble: last team in, first team out</span> : null}
            <span><i className="wreck" />Wrecked = mathematically eliminated</span>
          </div>
        </div>

        <div className="pr-replay">
          <button type="button" className="pr-btn pr-play" onClick={play} aria-label={playing ? "Pause the replay" : "Replay the season from week 1"}>{playing ? "❚❚ Pause" : week >= model.latestWeek ? "▶ Replay season" : "▶ Resume"}</button>
          <label className="pr-slider">
            <span className="pr-kicker">Replay the race · Week {week === 0 ? "0 (kickoff)" : week} of {model.latestWeek}</span>
            <input type="range" min={0} max={model.latestWeek} step={1} value={week}
              onChange={e => { setPlaying(false); goWeek(Number(e.target.value)); }}
              aria-valuetext={week === 0 ? "Before week 1" : `After week ${week}`} />
            <span className="pr-ticks" aria-hidden="true">
              {Array.from({ length: model.latestWeek + 1 }, (_, w) => <i key={w} className={headlineWeeks.has(w) ? "is-big" : ""} style={{ left: `${(w / Math.max(1, model.latestWeek)) * 100}%` }}>{w}</i>)}
            </span>
          </label>
          <div className="pr-camera">
            <button type="button" className="pr-btn pr-zoom-btn" onClick={() => setZoom(z => !z)} disabled={!focusId} title={focusId ? undefined : "Pick a car first"}>{focusId && zoom ? "Wide shot" : "Follow car"}</button>
            <button type="button" className="pr-btn" aria-pressed={!calm} onClick={() => setMotionPref(calm ? "on" : "off")}>{calm ? "Motion off" : "Motion on"}</button>
          </div>
        </div>

        <div className="pr-pitlane">
          {focusId ? <PitReport model={model} odds={baseline} ownerId={focusId} onClose={() => setFocusId(null)} />
            : <RunningOrder model={model} week={week} onFocus={focus} />}
          <aside className="pr-log" aria-labelledby="pr-log-title">
            <h3 id="pr-log-title">Race log · {week === 0 ? "the grid" : `Week ${week}`}</h3>
            {week === 0 ? <p className="pr-note">Twelve cars on the grid. Nobody has embarrassed themselves yet.</p> : (
              <ol>
                {weekEvents.map((e, i) => (
                  <li key={i} className={`k-${e.kind}`}>
                    <b>{eventCall(e.kind, `${e.week}-${e.owners.join()}`)}</b> {e.fact}
                  </li>
                ))}
              </ol>
            )}
            {week > 0 ? <Link className="pr-link" to={`/seasons/${model.season}/weeks/${week}`}>Every Week {week} box score →</Link> : null}
          </aside>
        </div>

      </section>

      <section className="pr-section" aria-labelledby="pr-moments">
        <h2 id="pr-moments" className="pr-h2"><EditableText id="race.reel.title" fallback="The Highlight Reel" /></h2>
        <p className="pr-sub"><EditableText id="race.reel.sub" fallback="The season's biggest real moments. Pick one to jump the race to that week." /></p>
        <ol className="pr-moments">
          {headlines.map((e, i) => (
            <li key={i}>
              <button type="button" onClick={() => { setPlaying(false); goWeek(e.week); trackRef.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth" }); }}>
                <span className="pr-moment-week">Wk {e.week}</span><span><b>{eventCall(e.kind, `${e.week}-${e.owners.join()}`)}</b> {e.fact}</span>
              </button>
              <Link className="pr-link" to={`/seasons/${model.season}/weeks/${e.week}`} aria-label={`Week ${e.week} results`}>Box scores →</Link>
            </li>
          ))}
        </ol>
      </section>

      <section className="pr-section" aria-labelledby="pr-telemetry">
        <h2 id="pr-telemetry" className="pr-h2"><EditableText id="race.telemetry.title" fallback="Race Control · Telemetry" /></h2>
        <p className="pr-sub">As of Week {model.latestWeek}. Odds from {SIMULATIONS.toLocaleString("en-US")} simulations with the league's rules; "Clinched" and "Eliminated" are mathematical certainties, everything else is "Racing".</p>
        <TelemetryCards model={model} odds={baseline} focusId={focusId} onFocus={focusAndScroll} />
      </section>

      <section className="pr-section pr-yard-section" aria-labelledby="pr-junk">
        <h2 id="pr-junk" className="pr-h2"><EditableText id="race.junk.title" fallback="The Playoff Junkyard" /></h2>
        <p className="pr-sub"><EditableText id="race.junk.sub" fallback="Nobody gets towed here on a hunch. A car is only wrecked once no combination of the remaining results can save it." /></p>
        <Junkyard model={model} odds={baseline} />
      </section>

      <section className="pr-section" aria-labelledby="pr-turns">
        <h2 id="pr-turns" className="pr-h2"><EditableText id="race.turns.title" fallback="The Most Dangerous Turns" /></h2>
        <p className="pr-sub"><EditableText id="race.turns.sub" fallback="The upcoming games that move the playoff picture most, ranked by how far each result swings the two teams' odds." /></p>
        {!model.remaining.length ? <p className="pr-empty">No regular-season games left. Every turn has been taken.</p>
          : hasOdds ? <DangerousTurns model={model} baseline={baseline} /> : <p className="pr-empty">No scoring model in this data snapshot, so no odds to swing.</p>}
      </section>

      <section className="pr-section pr-machine-section" aria-labelledby="pr-machine">
        <MachineHeader />
        <h2 id="pr-machine" className="pr-h2 sr-only">Count Calamity's Alternate Universe Machine</h2>
        <ScenarioMachine model={model} baseline={baseline} scenario={scenario} picks={picks} setPicks={setPicks} teamId={needsTeam} setTeamId={setNeedsTeam} />
      </section>

      <section className="pr-section" aria-labelledby="pr-stocks">
        <h2 id="pr-stocks" className="pr-h2"><EditableText id="race.stocks.title" fallback="The FFBFFL Stock Exchange" /></h2>
        <p className="pr-sub"><EditableText id="race.stocks.sub" fallback="Who's been scoring, regardless of who they happened to play." /></p>
        <StockExchange model={model} focusId={focusId} onFocus={focusAndScroll} />
      </section>

      <Methodology model={model} />
    </div>
  );
}

function TitleCard({ model }: { model: RaceModel }) {
  const n = model.teams.length, P = model.rules.playoffTeams;
  return (
    <header className="pr-title">
      <svg className="pr-title-burst" viewBox="-500 -500 1000 1000" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
        {Array.from({ length: 24 }, (_, i) => <path key={i} d="M0 0 L-70 -760 L70 -760 Z" transform={`rotate(${i * 15})`} fill={i % 2 ? "#8b1a1a" : "#a3262a"} />)}
      </svg>
      <div className="pr-title-inner">
        <p className="pr-title-kicker">{model.season} season · Week {model.latestWeek} · <Link to="/season">Standings and stats</Link></p>
        <h1><span className="pr-title-ffbffl">FFBFFL</span><span className="pr-title-main"><EditableText id="race.hero" fallback="The Race to the Playoffs" /></span></h1>
        <p className="pr-title-tag"><EditableText id="race.tagline" fallback={`${n} degenerates. ${P} playoff spots. One checkered flag.`} /></p>
      </div>
      <div className="pr-title-flag" aria-hidden="true" />
    </header>
  );
}

function MachineHeader() {
  return (
    <div className="pr-machine-head">
      <svg viewBox="0 0 420 150" aria-hidden="true" className="pr-machine-art">
        <rect x="40" y="30" width="250" height="100" rx="8" fill="#3f6f8f" stroke="#1a1a1a" strokeWidth="5" />
        {[80, 150, 220].map((x, i) => (
          <g key={x} transform={`translate(${x} 72)`}>
            <circle r="24" fill="#f6efdf" stroke="#1a1a1a" strokeWidth="4" />
            <line x1="0" y1="0" x2={[14, -10, 16][i]} y2={[-16, -18, 8][i]} stroke="#8b1a1a" strokeWidth="4" strokeLinecap="round" className="pr-needle" />
          </g>
        ))}
        <rect x="64" y="104" width="200" height="14" fill="#1a1a1a" />
        <rect x="68" y="107" width="120" height="8" fill="#f0b423" className="pr-meter" />
        <path d="M290 60 h40 v-30 h20 v90 h-20 v-30 h-40 Z" fill="#c9b48e" stroke="#1a1a1a" strokeWidth="4" />
        <line x1="340" y1="30" x2="380" y2="6" stroke="#1a1a1a" strokeWidth="6" strokeLinecap="round" className="pr-lever-art" />
        <circle cx="382" cy="6" r="9" fill="#8b1a1a" stroke="#1a1a1a" strokeWidth="3" />
        {/* the Count: top hat and monocle peering over the machine */}
        <g transform="translate(160 30)">
          <rect x="-26" y="-34" width="52" height="34" fill="#1a1a1a" /><rect x="-40" y="-4" width="80" height="8" rx="3" fill="#1a1a1a" />
          <rect x="-26" y="-12" width="52" height="7" fill="#8b1a1a" />
        </g>
        <path d="M20 140 h380" stroke="#1a1a1a" strokeWidth="5" />
      </svg>
      <div>
        <p className="pr-kicker"><EditableText id="race.machine.kicker" fallback="A public service of the commissioner's office" /></p>
        <p className="pr-h2 pr-machine-title" aria-hidden="true"><EditableText id="race.machine.title" fallback="Count Calamity's Alternate Universe Machine" /></p>
        <p className="pr-sub"><EditableText id="race.machine.sub" fallback="Rig any remaining game and watch the odds lurch. Nothing here is real until it happens on ESPN. Same simulator and rules as the odds race." /></p>
      </div>
    </div>
  );
}

function Methodology({ model }: { model: RaceModel }) {
  return (
    <section className="pr-section pr-method" aria-labelledby="pr-method">
      <h2 id="pr-method" className="pr-h2"><EditableText id="race.method.title" fallback="How the numbers work" /></h2>
      <div className="pr-method-cols">
        <div>
          <h3>Standings and seeds</h3>
          <p>Rebuilt for every week from the published game results. Seeding follows the rules ESPN applies to this league{model.rules.divisions ? ": the two division leaders take seeds 1 and 2 (and the byes), everyone else is ranked by record" : ": ranked by record"}; ties go to head-to-head record among the tied teams, then division record (when they share a division), then total points. {model.rulesVerified ? `These rules reproduce ESPN's actual ${model.season} seeds exactly; they are not verified for older seasons.` : "Right now they do not match ESPN's published seeds, so treat the order as approximate."}{model.rules.divisions ? " ESPN's files don't name the divisions, so they're read from the schedule: division rivals meet twice." : ""}</p>
        </div>
        <div>
          <h3>Clinched and eliminated</h3>
          {!model.rulesVerified ? <p><b>Switched off right now:</b> the seeding rules don't reproduce ESPN's current seeds for this data, so the page won't call anyone clinched or eliminated until they do.</p> : null}
          <p>Checked by brute force: every win/loss combination of the remaining games{model.current.method === "exact" ? ` (${model.current.outcomes.toLocaleString("en-US")} of them right now)` : ""}. Future points are unknown, so a team is only "clinched" if it gets in even when every tie on wins goes against it, and only "eliminated" if it misses even when every tie goes its way. That can make a verdict arrive a week late; it can't make one wrong. With many games left the page uses a simpler bound that is also never wrong but catches fewer cases.</p>
        </div>
        <div>
          <h3>Odds</h3>
          <p>{SIMULATIONS.toLocaleString("en-US")} seeded simulations of the rest of the season, scores drawn from each team's shrunk average and the league-wide spread, using the division and head-to-head rules. There are no saved odds for past weeks, so replays show standings only.</p>
        </div>
        <div>
          <h3>Jokes</h3>
          <p><EditableText id="race.method.jokes" fallback="Every sentence that states a fact comes from the data. The crew chief, the race caller and the Count are making the rest up." /></p>
        </div>
      </div>
    </section>
  );
}

/** Fold same-week clinches and eliminations into one line each. */
function mergeEvents(model: RaceModel, events: RaceEvent[]): RaceEvent[] {
  const out: RaceEvent[] = [], groups = new Map<string, RaceEvent[]>();
  for (const e of events) {
    if (e.kind === "clinched" || e.kind === "eliminated" || e.kind === "bye-clinched") {
      const k = `${e.week}-${e.kind}`; groups.set(k, [...(groups.get(k) ?? []), e]);
    } else out.push(e);
  }
  const verb = { clinched: "mathematically clinched a playoff spot", eliminated: "mathematically eliminated", "bye-clinched": "clinched a first-round bye" } as const;
  for (const list of groups.values()) {
    if (list.length === 1) { out.push(list[0]); continue; }
    const names = list.map(e => model.byId.get(e.owners[0])?.name ?? e.owners[0]);
    const kind = list[0].kind as keyof typeof verb;
    const joined = `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
    out.push({ ...list[0], owners: list.map(e => e.owners[0]),
      fact: kind === "eliminated" ? `${joined} were ${verb[kind]}.` : `${joined} ${verb[kind]}.` });
  }
  return out;
}

/** At most one headline per week (two for the latest), biggest first, shown in week order. */
function pickHeadlines(events: RaceEvent[]): RaceEvent[] {
  const latest = Math.max(0, ...events.map(e => e.week));
  const byWeek = new Map<number, RaceEvent[]>();
  for (const e of events) byWeek.set(e.week, [...(byWeek.get(e.week) ?? []), e]);
  const out: RaceEvent[] = [];
  for (const [week, list] of byWeek) out.push(...list.sort((a, b) => b.weight - a.weight).slice(0, week === latest ? 3 : 1));
  return out.sort((a, b) => a.week - b.week);
}

function RunningOrder({ model, week, onFocus }: { model: RaceModel; week: number; onFocus: (id: string) => void }) {
  const snap = model.snapshots[week], P = model.rules.playoffTeams;
  return (
    <div className="pr-order">
      <p className="pr-kicker">Running order {week === 0 ? "at kickoff" : `after Week ${week}`} · pick a team for its pit-crew report</p>
      <table>
        <thead><tr><th scope="col">Seed</th><th scope="col">Team</th><th scope="col">W–L</th><th scope="col">PF</th><th scope="col">Status</th></tr></thead>
        <tbody>
          {snap.table.map(r => {
            const v = snap.verdicts[r.ownerId]?.playoff;
            return (
              <tr key={r.ownerId} className={r.seed === P ? "is-cut" : ""}>
                <td>{r.seed}{r.divisionLeader && model.rules.divisions ? <abbr title="Division leader">*</abbr> : null}</td>
                <th scope="row"><button type="button" onClick={() => onFocus(r.ownerId)}>{model.byId.get(r.ownerId)!.name}</button></th>
                <td>{recordOf(r)}</td>
                <td>{r.pf.toFixed(1)}</td>
                <td className={`v-${v}`}>{v === "clinched" ? "Clinched" : v === "eliminated" ? "Eliminated" : r.tiebreakOverNext === "head-to-head" ? "H2H edge" : r.tiebreakOverNext === "division-record" ? "Division-record edge" : r.tiebreakOverNext === "points" ? "Points edge" : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {model.rules.divisions ? <p className="pr-note">* Division leader ({model.divisionNames.join(" / ")}): seeded 1–2 with the byes. "Edge" = ahead of the next team on the same record.</p> : null}
    </div>
  );
}
