import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ARCHETYPES, BADGES, badgeValue, dash, firstName, num, ordinal, sceneCopy } from "./copy.mjs";
import { Count, Emblem, FlapRow, Scoreboard, Stamp, Trophy, Words, type TrophyTone } from "./objects";
import { prefersReducedMotion, useCountUp, useTypewriter } from "./motion";
import type { OwnerWrap, SceneData, SceneType } from "./types";

export interface SceneProps<K extends SceneType> {
  d: SceneData[K];
  owner: OwnerWrap;
  season: number;
  message: string;
}

const delay = (ms: number) => ({ "--d": `${ms}ms` }) as CSSProperties;

/** "Marvin Harrison Jr." -> "Harrison": the last real word of a player's name. */
function lastName(name: string): string {
  const words = name.split(" ").filter((w) => !/^(jr\.?|sr\.?|ii|iii|iv|v)$/i.test(w));
  return words[words.length - 1] ?? name;
}

function Scene({ type, children, copy }: { type: string; children: ReactNode; copy?: { title: string; body: string; note: string } }) {
  return (
    <section className={`w-scene w-scene-${type}`}>
      <div className="w-stage">{children}</div>
      {copy ? <Words {...copy} /> : null}
    </section>
  );
}

// -- The letter -------------------------------------------------------------

export function LetterScene({ owner, message, season }: SceneProps<"letter">) {
  const text = useTypewriter(message, { delay: 1300, total: Math.min(5200, 1400 + message.length * 22) });
  return (
    <section className="w-scene w-scene-letter">
      <div className="w-envelope" aria-hidden="true"><span className="w-envelope-flap" /></div>
      <article className="w-letter" aria-label={`Message from the commissioner to ${owner.name}`}>
        <p className="w-letter-to">{firstName(owner.name)},</p>
        <p className="w-letter-text" aria-hidden="true">{text}<span className="w-caret" /></p>
        <p className="w-sr">{message}</p>
        <p className="w-letter-sign">Dom<span>Commissioner, FFBFFL {season}</span></p>
      </article>
    </section>
  );
}

// -- Opener: a ticket stub for the season -----------------------------------

export function OpenerScene({ d, owner, season }: SceneProps<"opener">) {
  const copy = sceneCopy("opener", d, owner);
  const stamp = d.seed === 1 ? "No. 1 seed" : d.bye ? "Bye week" : d.made_playoffs ? `Seed ${d.seed}` : d.seed === d.league_size ? "Last place" : `${ordinal(d.seed)} place`;
  return (
    <Scene type="opener" copy={copy}>
      <div className="w-ticket">
        <div className="w-ticket-main">
          <span className="w-ticket-league">FFBFFL {season} regular season</span>
          <span className="w-ticket-team">{d.team_name}</span>
          <span className="w-ticket-record">{d.wins}<i>–</i>{d.losses}{d.ties ? <><i>–</i>{d.ties}</> : null}</span>
          <span className="w-ticket-foot"><Count to={d.points_for} delay={900} /> points · {ordinal(d.points_rank)} in the league</span>
        </div>
        <div className="w-ticket-stub"><span>Admit one</span><b>{firstName(owner.name)}</b></div>
        <Stamp tone={d.made_playoffs ? "hot" : "ink"} delay={1300} angle={-11}>{stamp}</Stamp>
      </div>
    </Scene>
  );
}

// -- Memory lane --------------------------------------------------------------

/** Splits a team name into board lines of at most `width` characters, at spaces when it can. */
function boardLines(name: string, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of name.split(" ")) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= width) line = next;
    else { if (line) lines.push(line); line = word.slice(0, width); }
  }
  if (line) lines.push(line);
  return lines.slice(0, 2);
}

export function NameGameScene({ d, owner }: SceneProps<"name_game">) {
  const width = Math.min(16, Math.max(8, ...d.names.map((n) => n.name.length)));
  const many = d.names.length > 4;
  return (
    <Scene type="name_game" copy={sceneCopy("name_game", d, owner)}>
      <div className={`w-departures${many ? " is-many" : ""}`}>
        <div className="w-departures-head"><span>Departures</span></div>
        {d.names.map((n, i) => (
          <div className="w-departures-stack" key={`${n.name}-${n.first_season}`} style={delay(i * 900)}>
            <span className="w-departures-year">{n.first_season === n.last_season ? n.first_season : `${n.first_season}–${String(n.last_season).slice(2)}`}</span>
            {boardLines(n.name, width).map((line, k) => (
              <FlapRow key={k} text={line} width={width} delay={300 + i * 900 + k * 250} className={i === d.names.length - 1 ? "is-now" : ""} />
            ))}
          </div>
        ))}
      </div>
    </Scene>
  );
}

export function TimeMachineScene({ d, owner, season }: SceneProps<"time_machine">) {
  const year = Math.round(useCountUp(d.first_season, { from: season, duration: 1500, delay: 200 }));
  const [playing, setPlaying] = useState(prefersReducedMotion());
  useEffect(() => { const t = window.setTimeout(() => setPlaying(true), 1900); return () => window.clearTimeout(t); }, []);
  return (
    <Scene type="time_machine" copy={sceneCopy("time_machine", d, owner)}>
      <div className={`w-vhs${playing ? " is-playing" : ""}`}>
        <div className="w-vhs-screen">
          <span className="w-vhs-mode">{playing ? "PLAY ▶" : "◀◀ REW"}</span>
          <span className="w-vhs-year">{playing ? d.first_season : year}</span>
        </div>
        <div className="w-polaroids">
          <figure className="w-polaroid w-polaroid-then">
            <div className="w-polaroid-photo"><b>{dash(d.first.record)}</b><span>{d.first.first_pick ? `1st pick: ${d.first.first_pick.name}` : "Year one"}</span></div>
            <figcaption>{d.first.team_name}, {d.first_season}</figcaption>
          </figure>
          <figure className="w-polaroid w-polaroid-now">
            <div className="w-polaroid-photo"><b>{dash(d.now.record)}</b><span>{d.now.first_pick ? `1st pick: ${d.now.first_pick.name}` : "This year"}</span></div>
            <figcaption>{d.now.team_name}, {season}</figcaption>
          </figure>
        </div>
      </div>
    </Scene>
  );
}

export function TrophiesScene({ d, owner }: SceneProps<"trophies">) {
  const seasons = d.past_seasons;
  return (
    <Scene type="trophies" copy={sceneCopy("trophies", d, owner)}>
      <div className="w-shelf-wall">
        <div className="w-shelf" style={{ "--n": seasons.length } as CSSProperties}>
          {seasons.map((s, i) => {
            const tone: TrophyTone = d.titles.includes(s) ? "gold" : d.runner_ups.includes(s) ? "silver" : (d.thirds ?? []).includes(s) ? "bronze" : "ghost";
            const size = tone === "gold" ? 46 : tone === "silver" ? 40 : tone === "bronze" ? 36 : 30;
            return (
              <div key={s} className={`w-shelf-slot is-${tone}`} style={delay(400 + i * 160)}>
                <Trophy tone={tone} size={size} />
                <span>{String(s).slice(2)}</span>
              </div>
            );
          })}
        </div>
        {!d.titles.length ? <div className="w-placard" style={delay(1600)}>Reserved</div> : null}
        <div className="w-shelf-key" aria-hidden="true"><span><Trophy tone="gold" size={16} />1st</span><span><Trophy tone="silver" size={16} />2nd</span><span><Trophy tone="bronze" size={16} />3rd</span></div>
      </div>
    </Scene>
  );
}

export function MirrorScene({ d, owner }: SceneProps<"mirror">) {
  const down = d.win_change < 0;
  return (
    <Scene type="mirror" copy={sceneCopy("mirror", d, owner)}>
      <div className={`w-mirror${down ? " is-down" : " is-up"}`}>
        <div className="w-mirror-glass">
          <div className="w-mirror-then"><span>{d.then.season}</span><b>{dash(d.then.record)}</b></div>
          <div className="w-mirror-line" />
          <div className="w-mirror-now"><span>{d.now.season}</span><b>{dash(d.now.record)}</b></div>
          {down ? (
            <svg className="w-mirror-crack" viewBox="0 0 200 260" aria-hidden="true">
              <path d="M96 0L108 60 84 104 118 150 92 196 104 260M108 60L150 72M84 104L40 96M118 150L170 170" />
            </svg>
          ) : (
            <div className="w-sparkles" aria-hidden="true">{[0, 1, 2, 3, 4].map((i) => <i key={i} style={delay(1400 + i * 160)} />)}</div>
          )}
        </div>
      </div>
    </Scene>
  );
}

// -- The season -------------------------------------------------------------

function smoothPath(points: [number, number][]): string {
  if (points.length < 2) return "";
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i - 1] ?? points[i], p1 = points[i], p2 = points[i + 1], p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1].toFixed(1)}`;
  }
  return d;
}

export function RollercoasterScene({ d, owner }: SceneProps<"rollercoaster">) {
  const W = 360, H = 230, ground = 206, top = 34;
  const scores = d.weeks.map((w) => w.score), medians = d.weeks.map((w) => w.median);
  const lo = Math.min(...scores, ...medians) - 8, hi = Math.max(...scores, ...medians) + 8;
  const x = (i: number) => 22 + (i * (W - 44)) / Math.max(1, d.weeks.length - 1);
  const y = (v: number) => top + ((hi - v) / (hi - lo)) * (ground - 20 - top);
  const pts = d.weeks.map((w, i) => [x(i), y(w.score)] as [number, number]);
  const path = smoothPath(pts);
  const medianPath = smoothPath(d.weeks.map((w, i) => [x(i), y(w.median)] as [number, number]));
  const track = useRef<SVGPathElement>(null);
  const [cart, setCart] = useState<{ x: number; y: number; a: number } | null>(null);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const len = el.getTotalLength();
    const place = (p: number) => {
      const a = el.getPointAtLength(p * len), b = el.getPointAtLength(Math.min(len, p * len + 1));
      setCart({ x: a.x, y: a.y, a: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI });
    };
    if (prefersReducedMotion()) { place(1); return; }
    let frame = 0, start = 0;
    const timer = window.setTimeout(() => {
      const tick = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / 4200);
        place(p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2);
        if (p < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
    }, 900);
    return () => { window.clearTimeout(timer); cancelAnimationFrame(frame); };
  }, [path]);
  const bi = d.weeks.findIndex((w) => w.week === d.best.week), wi = d.weeks.findIndex((w) => w.week === d.worst.week);
  return (
    <Scene type="rollercoaster" copy={sceneCopy("rollercoaster", d, owner)}>
      <svg className="w-coaster" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Weekly scores: ${scores.map(num).join(", ")}`}>
        {pts.map(([px, py], i) => <line key={i} className="w-pillar" x1={px} y1={py + 4} x2={px} y2={ground} style={delay(i * 40)} />)}
        <line className="w-ground" x1="0" y1={ground} x2={W} y2={ground} />
        <path className="w-median" d={medianPath} />
        <path ref={track} className="w-track" d={path} pathLength={1} />
        <path className="w-track-rail" d={path} pathLength={1} />
        {d.weeks.map((w, i) => (
          <g key={w.week} className={`w-week-dot is-${w.result}`} style={delay(700 + i * 60)}>
            <circle cx={x(i)} cy={ground + 12} r="5" />
            <text x={x(i)} y={ground + 15.5}>{w.result}</text>
          </g>
        ))}
        <g className="w-flag is-best" style={delay(2600)} transform={`translate(${pts[bi][0]},${pts[bi][1]})`}>
          <line y1="-4" y2="-26" /><rect x="0" y="-27" width="54" height="15" rx="2" /><text x="4" y="-16">Wk {d.best.week} · {num(d.best.score)}</text>
        </g>
        <g className="w-flag is-worst" style={delay(3600)} transform={`translate(${pts[wi][0]},${pts[wi][1]})`}>
          <line y1="4" y2="22" /><rect x={pts[wi][0] > W - 60 ? -54 : 0} y="18" width="54" height="15" rx="2" /><text x={(pts[wi][0] > W - 60 ? -54 : 0) + 4} y="29">Wk {d.worst.week} · {num(d.worst.score)}</text>
        </g>
        {cart ? (
          <g className="w-cart" transform={`translate(${cart.x},${cart.y}) rotate(${cart.a})`}>
            <rect x="-11" y="-13" width="22" height="10" rx="3" /><circle cx="-6" cy="-2" r="3" /><circle cx="6" cy="-2" r="3" />
          </g>
        ) : null}
        <text className="w-median-label" x={4} y={y(medians[0]) + 14}>league median</text>
      </svg>
    </Scene>
  );
}

export function StreakScene({ d, owner }: SceneProps<"streak">) {
  const longest = useMemo(() => {
    // indexes inside the longest run of the dominant streak type
    const want = d.longest_win >= d.longest_loss ? "W" : "L", len = Math.max(d.longest_win, d.longest_loss);
    let run = 0;
    for (let i = 0; i < d.results.length; i++) {
      run = d.results[i] === want ? run + 1 : 0;
      if (run === len) return new Set(Array.from({ length: len }, (_, k) => i - k));
    }
    return new Set<number>();
  }, [d]);
  return (
    <Scene type="streak" copy={sceneCopy("streak", d, owner)}>
      <div className="w-dominoes" role="img" aria-label={`Results by week: ${d.results.join(" ")}`}>
        {d.results.map((r, i) => (
          <div key={i} className={`w-domino is-${r}${longest.has(i) ? " is-run" : ""}`} style={delay(600 + i * 140)}>
            <span className="w-domino-face"><b>{r}</b><small>Wk {i + 1}</small></span>
          </div>
        ))}
      </div>
    </Scene>
  );
}

export function HeartbreakScene({ d, owner }: SceneProps<"heartbreak">) {
  const g = d.closest_loss ?? d.closest_win;
  if (!g) return null;
  return (
    <Scene type="heartbreak" copy={sceneCopy("heartbreak", d, owner)}>
      <Scoreboard
        caption={`Week ${g.week}`}
        home={{ name: owner.team_name, score: g.score }}
        away={{ name: g.opponent_team_name, score: g.opponent_score }}
        crack={g.result === "L"}
        duration={3200}
      />
    </Scene>
  );
}

export function LuckScene({ d, owner }: SceneProps<"luck">) {
  const reels = [
    { label: "Real record", value: dash(d.record) },
    { label: "Wins your points earned", value: num(d.expected_wins) },
    { label: "Vs. everyone, every week", value: dash(d.all_play_record) },
  ];
  return (
    <Scene type="luck" copy={sceneCopy("luck", d, owner)}>
      <div className="w-slot">
        <div className="w-slot-top">{d.schedule_luck >= 1.5 ? "Jackpot" : d.schedule_luck <= -1.5 ? "Tilt" : "Even money"}</div>
        <div className="w-slot-reels">
          {reels.map((r, i) => (
            <div key={r.label} className="w-reel">
              <div className="w-reel-window">
                <div className="w-reel-strip" style={delay(300 + i * 600)}>
                  {["7", "★", "W", "L", "♥", "7", "★", "L", "W"].map((s, k) => <span key={k}>{s}</span>)}
                  <span className="w-reel-final">{r.value}</span>
                </div>
              </div>
              <small>{r.label}</small>
            </div>
          ))}
        </div>
        <span className="w-slot-lever" aria-hidden="true" />
      </div>
    </Scene>
  );
}

export function RivalScene({ d, owner }: SceneProps<"rival">) {
  return (
    <Scene type="rival" copy={sceneCopy("rival", d, owner)}>
      <div className="w-poster">
        <span className="w-poster-top">The rematch nobody asked for</span>
        <div className="w-poster-fighters">
          <b className={`w-poster-left${firstName(owner.name).length > 6 ? " is-long" : ""}`}>{firstName(owner.name)}</b>
          <span className="w-poster-vs">vs</span>
          <b className={`w-poster-right${firstName(d.name).length > 6 ? " is-long" : ""}`}>{firstName(d.name)}</b>
        </div>
        <dl className="w-poster-tape">
          <div><dt>All-time</dt><dd>{dash(d.all_time.record)}</dd></div>
          <div><dt>Meetings</dt><dd>{d.all_time.meetings}</dd></div>
          <div><dt>This year</dt><dd>{d.this_year.length ? d.this_year.map((g) => g.result).join(" ") : "None"}</dd></div>
        </dl>
      </div>
    </Scene>
  );
}

// -- People -----------------------------------------------------------------

export function MvpScene({ d, owner }: SceneProps<"mvp">) {
  const words = d.mvp.name.split(" ");
  const cast = d.top_players.filter((p) => p.player_id !== d.mvp.player_id).slice(0, 3);
  return (
    <Scene type="mvp" copy={sceneCopy("mvp", d, owner)}>
      <div className="w-spot">
        <span className="w-spot-beam" aria-hidden="true" />
        <div className="w-spot-name">{words.map((w, i) => <span key={i} style={delay(500 + i * 220)}>{w}</span>)}</div>
        <div className="w-spot-tag">{d.mvp.position} · {d.mvp.nfl_team}</div>
        <div className="w-spot-points"><Count to={d.mvp.points} delay={1100} duration={1800} /><small>pts</small></div>
        <ul className="w-spot-cast" aria-label="Supporting cast">
          {cast.map((p, i) => <li key={p.player_id} style={delay(2300 + i * 200)}>{p.name} <b>{num(p.points)}</b></li>)}
        </ul>
      </div>
    </Scene>
  );
}

export function DraftScene({ d, owner }: SceneProps<"draft">) {
  return (
    <Scene type="draft" copy={sceneCopy("draft", d, owner)}>
      <div className="w-film" aria-hidden="true">
        <div className="w-film-strip">
          {[...d.picks, ...d.picks].map((p, i) => (
            <span key={i} className={`w-film-frame${d.steal?.overall_pick === p.overall_pick ? " is-steal" : d.bust?.overall_pick === p.overall_pick ? " is-bust" : ""}`}>
              <small>R{p.round}</small>{p.position === "D/ST" ? p.name.replace(/\s*D\/ST$/, "") : lastName(p.name)}
            </span>
          ))}
        </div>
      </div>
      <div className="w-prints">
        {d.steal ? (
          <figure className="w-print" style={delay(1300)}>
            <b>{d.steal.name}</b><span>Pick {d.steal.overall_pick} · {num(d.steal.season_points)} pts</span>
            <Stamp tone="hot" delay={2000} angle={-9}>Steal</Stamp>
          </figure>
        ) : null}
        {d.bust ? (
          <figure className="w-print" style={delay(1700)}>
            <b>{d.bust.name}</b><span>Round {d.bust.round} · {num(d.bust.season_points)} pts</span>
            <Stamp tone="ink" delay={2500} angle={7}>Bust</Stamp>
          </figure>
        ) : null}
      </div>
    </Scene>
  );
}

export function BenchScene({ d, owner }: SceneProps<"bench">) {
  const worst = Object.entries(d.weekly_regret).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const order = worst.length === 3 ? [worst[1], worst[0], worst[2]] : worst;
  const p = d.painful_sit;
  return (
    <Scene type="bench" copy={sceneCopy("bench", d, owner)}>
      <div className="w-graveyard">
        <span className="w-fog" aria-hidden="true" />
        {order.map(([week, pts], i) => (
          <div key={week} className={`w-tomb${week === worst[0][0] ? " is-big" : ""}`} style={delay(400 + i * 350)}>
            <span>R.I.P.</span>
            <b>{num(pts)}</b>
            <small>Week {week}</small>
            {week === worst[0][0] && p && String(p.week) === week ? <em>{lastName(p.benched.name)}, {num(p.benched.points)}</em> : null}
          </div>
        ))}
        <div className="w-dirt" />
      </div>
    </Scene>
  );
}

export function BadgesScene({ d, owner }: SceneProps<"badges">) {
  return (
    <Scene type="badges" copy={sceneCopy("badges", d, owner)}>
      <div className="w-jacket">
        {d.badges.map((b, i) => (
          <div key={b.key} className="w-patch" style={{ ...delay(400 + i * 380), "--r": `${[-8, 6, -3, 9][i % 4]}deg` } as CSSProperties}>
            <span>{BADGES[b.key] ?? b.key}</span>
            <b>{badgeValue(b.key, b.value)}</b>
          </div>
        ))}
      </div>
    </Scene>
  );
}

export function ArchetypeScene({ d, owner }: SceneProps<"archetype">) {
  const a = ARCHETYPES[d.key] ?? ARCHETYPES.grinder;
  return (
    <Scene type="archetype" copy={{ ...sceneCopy("archetype", d, owner), title: "" }}>
      <div className="w-fortune">
        <div className="w-fortune-card">
          <div className="w-fortune-back" aria-hidden="true" />
          <div className="w-fortune-front">
            <Emblem kind={d.key} />
            <h3>{a.label}</h3>
            <span>{firstName(owner.name)}, {owner.team_name}</span>
          </div>
        </div>
      </div>
    </Scene>
  );
}

export function ShareScene({ owner, season, onSave, saving }: SceneProps<"share"> & { onSave: () => void; saving: string }) {
  const o = owner.data.opener!, mvp = owner.data.mvp?.mvp, arch = ARCHETYPES[owner.archetype.key] ?? ARCHETYPES.grinder;
  const best = owner.data.rollercoaster?.best;
  return (
    <section className="w-scene w-scene-share">
      <div className="w-share-card" aria-label="Your Wrapped summary card">
        <span className="w-share-top">FFBFFL Wrapped {season}</span>
        <h3>{owner.team_name}</h3>
        <p className="w-share-owner">{owner.name}</p>
        <div className="w-share-record">{dash(o.record)}</div>
        <dl>
          <div><dt>Finish</dt><dd>{o.made_playoffs ? `Seed ${o.seed}` : `${ordinal(o.seed)} place`}</dd></div>
          <div><dt>Points</dt><dd>{num(o.points_for)}</dd></div>
          {mvp ? <div><dt>MVP</dt><dd>{mvp.name}</dd></div> : null}
          {best ? <div><dt>Best week</dt><dd>{num(best.score)} in Week {best.week}</dd></div> : null}
        </dl>
        <div className="w-share-type"><Emblem kind={owner.archetype.key} /><span>{arch.label}</span></div>
      </div>
      <div className="w-share-actions" onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        <button type="button" className="w-button w-button-hot" onClick={onSave}>{saving || "Save the card"}</button>
      </div>
      <p className="w-share-hint">On a phone this opens the share sheet. On a computer it downloads.</p>
    </section>
  );
}

export const OWNER_SCENES: { [K in SceneType]?: (props: SceneProps<K>) => ReactNode } = {
  letter: LetterScene,
  opener: OpenerScene,
  name_game: NameGameScene,
  time_machine: TimeMachineScene,
  trophies: TrophiesScene,
  mirror: MirrorScene,
  rollercoaster: RollercoasterScene,
  streak: StreakScene,
  heartbreak: HeartbreakScene,
  luck: LuckScene,
  rival: RivalScene,
  mvp: MvpScene,
  draft: DraftScene,
  bench: BenchScene,
  badges: BadgesScene,
  archetype: ArchetypeScene,
};
