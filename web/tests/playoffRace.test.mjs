import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import test from 'node:test';
import { buildSync } from 'esbuild';

// The race engine imports the shared playoff simulator, so bundle the two
// together (esbuild ships with Vite) and load the result as a module.
const bundle = (entry) => {
  const { outputFiles } = buildSync({ entryPoints: [new URL(entry, import.meta.url).pathname], bundle: true, write: false, format: 'esm', platform: 'neutral', logLevel: 'silent' });
  return import(`data:text/javascript;base64,${Buffer.from(outputFiles[0].text).toString('base64')}`);
};
const E = await bundle('../src/features/playoffRace/raceEngine.ts');
const S = await bundle('../src/lib/playoffScenario.ts');

const dataPath = (p) => new URL(`../../data/${p}`, import.meta.url);
const haveData = existsSync(dataPath('current.json')) && existsSync(dataPath('matchups.json'));
const current = haveData ? JSON.parse(readFileSync(dataPath('current.json'), 'utf8')) : null;
const matchups = haveData ? JSON.parse(readFileSync(dataPath('matchups.json'), 'utf8')) : null;

/* ---------- small synthetic leagues ---------- */
let gid = 0;
const game = (week, home, away, winner = null, hs = 100, as = 90) => ({
  matchup_id: `g${++gid}`, season: 2030, week, game_type: 'regular', is_bye: false, completed: winner !== null,
  home_owner_id: home, away_owner_id: away, home_team_name: home, away_team_name: away,
  home_score: winner ? hs : null, away_score: winner ? as : null, winner: winner ?? 'UNDECIDED', margin: winner ? Math.abs(hs - as) : null,
});
const teams = (ids) => ids.map(id => ({ ownerId: id, teamName: id.toUpperCase() }));
const rules = (over = {}) => ({ playoffTeams: 2, byes: 0, divisions: null, headToHead: true, regularSeasonWeeks: 99, ...over });

test('head-to-head beats points for two teams on the same record', () => {
  const g = [game(1, 'a', 'b', 'HOME', 90, 80), game(2, 'b', 'c', 'HOME', 200, 10), game(2, 'a', 'd', 'AWAY', 50, 60), game(1, 'c', 'd', 'AWAY', 90, 100)];
  const r = rules();
  const table = E.rankTable(E.tableThrough(g, teams(['a', 'b', 'c', 'd']), 2, r), g, 2, r);
  // d is 2-0; a and b are both 1-1, b has far more points but a won the meeting.
  assert.deepEqual(table.slice(0, 3).map(x => x.ownerId), ['d', 'a', 'b']);
  assert.equal(table[1].tiebreakOverNext, 'head-to-head');
  const noH2H = { ...r, headToHead: false };
  assert.deepEqual(E.rankTable(E.tableThrough(g, teams(['a', 'b', 'c', 'd']), 2, noH2H), g, 2, noH2H).slice(0, 3).map(x => x.ownerId), ['d', 'b', 'a']);
});

test('division winners are seeded first even with a worse record', () => {
  const ids = ['a', 'b', 'c', 'd'], divisions = { a: 0, b: 0, c: 1, d: 1 };
  const g = [game(1, 'a', 'b', 'HOME'), game(1, 'c', 'd', 'HOME'), game(2, 'a', 'c', 'HOME'), game(2, 'b', 'd', 'HOME'),
    game(3, 'a', 'd', 'HOME'), game(3, 'b', 'c', 'HOME')];
  // a 3-0, b 2-1, c 1-2, d 0-3: c wins division 1 with a worse record than b.
  const r = rules({ playoffTeams: 3, byes: 2, divisions });
  const table = E.rankTable(E.tableThrough(g, teams(ids), 3, r), g, 3, r);
  assert.deepEqual(table.map(x => x.ownerId), ['a', 'c', 'b', 'd']);
  assert.equal(table[1].tiebreakOverNext, 'division');
  assert.ok(table[1].divisionLeader);
});

test('a head-to-head split between division rivals goes to division record before points', () => {
  const ids = ['a', 'b', 'c', 'd'], divisions = { a: 0, b: 0, c: 0, d: 1 };
  // a and b split their meetings; a beat c, b lost to c; b has far more points.
  const g = [game(1, 'a', 'b', 'HOME', 90, 80), game(2, 'b', 'a', 'HOME', 200, 80), game(3, 'a', 'c', 'HOME', 90, 80),
    game(3, 'b', 'd', 'HOME', 200, 10), game(4, 'c', 'b', 'HOME', 90, 80), game(4, 'a', 'd', 'AWAY', 80, 90)];
  // a: 2-2 (2-1 in division), b: 2-2 (1-2 in division)
  const r = rules({ playoffTeams: 3, byes: 0, divisions });
  const table = E.rankTable(E.tableThrough(g, teams(ids), 4, r), g, 4, r);
  const pos = (id) => table.findIndex(x => x.ownerId === id);
  assert.ok(pos('a') < pos('b'), table.map(x => x.ownerId).join());
});

test('divisions are inferred only from a clean twice-a-season schedule', () => {
  const ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const g = [];
  for (const [x, y] of [['a', 'b'], ['a', 'c'], ['b', 'c'], ['d', 'e'], ['d', 'f'], ['e', 'f']]) { g.push(game(1, x, y)); g.push(game(2, y, x)); }
  g.push(game(3, 'a', 'd'), game(3, 'b', 'e'), game(3, 'c', 'f'));
  const d = E.inferDivisions(g, 2030);
  assert.equal(d.a, d.b); assert.equal(d.b, d.c); assert.equal(d.d, d.e); assert.notEqual(d.a, d.d);
  assert.equal(Object.keys(d).length, ids.length);
  // One rematch outside a division is not a division.
  assert.equal(E.inferDivisions([...g, game(4, 'a', 'd')], 2030), null);
  assert.equal(E.inferDivisions(g.filter(x => !(x.home_owner_id === 'a' && x.away_owner_id === 'b')), 2030), null);
});

/* ---------- certainty: brute force against the real seeding function ---------- */

function permutations(n) {
  const out = [], a = [...Array(n).keys()];
  const go = (k) => { if (k === n) { out.push([...a]); return; } for (let i = k; i < n; i++) { [a[k], a[i]] = [a[i], a[k]]; go(k + 1); [a[k], a[i]] = [a[i], a[k]]; } };
  go(0); return out;
}
const rng = (seed) => () => { seed = (Math.imul(1664525, seed) + 1013904223) >>> 0; return seed / 4294967296; };

/** Ground truth by brute force: every result (optionally including ties) × every points ordering. */
function truth(lines, remaining, r, withTies) {
  const ids = lines.map(l => l.ownerId), n = ids.length, perms = permutations(n);
  const division = r.divisions ? ids.map(id => r.divisions[id]) : null;
  const anyIn = Array(n).fill(false), allIn = Array(n).fill(true), anyBye = Array(n).fill(false), allBye = Array(n).fill(true);
  const k = withTies ? 3 : 2, total = k ** remaining.length;
  for (let m = 0; m < total; m++) {
    const w = lines.map(l => l.wins); let x = m;
    for (const g of remaining) {
      const h = ids.indexOf(g.home_owner_id), a = ids.indexOf(g.away_owner_id), res = x % k; x = Math.floor(x / k);
      if (res === 0) w[h]++; else if (res === 1) w[a]++; else { w[h] += 0.5; w[a] += 0.5; }
    }
    for (const p of perms) {
      const order = S.seedOrderIdx(w, p, ids, division, null);
      order.forEach((t, rank) => {
        const inn = rank < r.playoffTeams, bye = rank < r.byes;
        if (inn) anyIn[t] = true; else allIn[t] = false;
        if (bye) anyBye[t] = true; else allBye[t] = false;
      });
    }
  }
  const v = {};
  ids.forEach((id, t) => { v[id] = { playoff: allIn[t] ? 'clinched' : anyIn[t] ? 'alive' : 'eliminated', bye: allBye[t] ? 'clinched' : anyBye[t] ? 'alive' : 'eliminated' }; });
  return v;
}

function randomLeague(seed, { divisions }) {
  const rand = rng(seed), ids = ['a', 'b', 'c', 'd', 'e', 'f'];
  const g = [];
  // Seven weeks of random pairings; the last few are left undecided.
  const undecided = 3 + Math.floor(rand() * 4);
  const weeks = 7;
  for (let w = 1; w <= weeks; w++) {
    const order = [...ids].sort(() => rand() - 0.5);
    for (let i = 0; i < 6; i += 2) g.push(game(w, order[i], order[i + 1], 'HOME'));
  }
  // Decide all but the last `undecided` games at random.
  g.forEach((x, i) => {
    if (i >= g.length - undecided) { x.completed = false; x.winner = 'UNDECIDED'; x.home_score = x.away_score = null; return; }
    x.winner = rand() < 0.5 ? 'HOME' : 'AWAY'; x.home_score = 80 + rand() * 60; x.away_score = 80 + rand() * 60;
  });
  const div = divisions ? { a: 0, b: 0, c: 0, d: 1, e: 1, f: 1 } : null;
  const r = rules({ playoffTeams: 4, byes: divisions ? 2 : 2, divisions: div, headToHead: false });
  const lastDone = Math.max(...g.filter(x => x.completed).map(x => x.week));
  const lines = E.tableThrough(g, teams(ids), weeks, r);
  return { lines, remaining: g.filter(x => !x.completed), r, lastDone };
}

for (const divisions of [false, true]) {
  test(`exact verdicts match brute force over every result and tiebreak (${divisions ? 'with' : 'no'} divisions)`, () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { lines, remaining, r } = randomLeague(seed * 7919, { divisions });
      const got = E.enumerateVerdicts(lines, remaining, r);
      assert.equal(got.method, 'exact');
      assert.deepEqual(got.verdicts, truth(lines, remaining, r, false), `league seed ${seed}`);
    }
  });
  test(`tied games never change a verdict when win totals are whole (${divisions ? 'with' : 'no'} divisions)`, () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { lines, remaining, r } = randomLeague(seed * 104729, { divisions });
      if (remaining.length > 5) continue; // 3^n × 720 orderings gets slow
      const exact = E.enumerateVerdicts(lines, remaining, r).verdicts, withTies = truth(lines, remaining, r, true);
      for (const id of Object.keys(exact)) {
        // A certainty claimed without ties must survive ties.
        if (exact[id].playoff !== 'alive') assert.equal(withTies[id].playoff, exact[id].playoff, `seed ${seed} ${id}`);
        if (exact[id].bye !== 'alive') assert.equal(withTies[id].bye, exact[id].bye, `seed ${seed} ${id} bye`);
      }
    }
  });
  test(`the quick bound never claims what enumeration denies (${divisions ? 'with' : 'no'} divisions)`, () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { lines, remaining, r } = randomLeague(seed * 31337, { divisions });
      const exact = E.enumerateVerdicts(lines, remaining, r).verdicts, bound = E.boundVerdicts(lines, remaining, r);
      for (const id of Object.keys(exact)) {
        if (bound[id].playoff !== 'alive') assert.equal(exact[id].playoff, bound[id].playoff, `seed ${seed} ${id}`);
        if (bound[id].bye !== 'alive') assert.equal(exact[id].bye, bound[id].bye, `seed ${seed} ${id} bye`);
      }
    }
  });
}

test('picks are held fixed and path analysis agrees with the verdicts', () => {
  const { lines, remaining, r } = randomLeague(4242, { divisions: true });
  const base = E.enumerateVerdicts(lines, remaining, r);
  for (const [id, path] of Object.entries(base.paths)) {
    for (const g of path) for (const side of [0, 1]) {
      const picked = E.enumerateVerdicts(lines, remaining, r, { [g.matchupId]: side === 0 ? 'HOME' : 'AWAY' }).verdicts[id];
      assert.equal(picked.playoff === 'eliminated', !g.possible[side]);
      assert.equal(picked.playoff === 'clinched', g.guaranteed[side]);
    }
  }
});

/* ---------- the real league ---------- */

// The race only covers the regular season. Once playoff weeks are played,
// latest_completed_week runs past it, so cap it the way the page does.
const regularWeek = () => Math.min(current.latest_completed_week, current.regular_season_weeks ?? current.latest_completed_week);

test('real data: 2026 seeds under the inferred rules match ESPN exactly', { skip: !haveData }, () => {
  const season = current.season, week = regularWeek();
  const divisions = E.inferDivisions(matchups, season);
  assert.ok(divisions, 'divisions inferred from the 2026 schedule');
  const cancun = ['tyler-kuiken', 'russell-cameron', 'dylan-williams', 'mikey-fidler', 'dominick-cifelli', 'justin-ripple'];
  for (const id of cancun) assert.equal(divisions[id], divisions[cancun[0]]);
  const r = { playoffTeams: 6, byes: 2, divisions, headToHead: true, regularSeasonWeeks: current.regular_season_weeks };
  const games = E.regularGames(matchups, season, r);
  const table = E.rankTable(E.tableThrough(games, current.standings.map(s => ({ ownerId: s.owner_id, teamName: s.team_name })), week, r), games, week, r);
  const espn = Object.fromEntries(current.standings.map(s => [s.owner_id, s.playoff_seed]));
  assert.deepEqual(table.map(x => espn[x.ownerId]), table.map((_, i) => i + 1));
  // Records and points reconcile with the published standings.
  for (const row of table) {
    const s = current.standings.find(x => x.owner_id === row.ownerId);
    assert.equal(row.wins, s.wins + s.ties * 0.5); assert.equal(row.losses, s.losses);
    assert.ok(Math.abs(row.pf - s.points_for) < 0.011);
  }
});

test('real data: replay snapshots are consistent week to week', { skip: !haveData }, () => {
  const season = current.season, week = regularWeek();
  const divisions = E.inferDivisions(matchups, season);
  const r = { playoffTeams: 6, byes: 2, divisions, headToHead: true, regularSeasonWeeks: current.regular_season_weeks };
  const games = E.regularGames(matchups, season, r);
  const snaps = E.buildSnapshots(games, current.standings.map(s => ({ ownerId: s.owner_id, teamName: s.team_name })), r, week);
  assert.equal(snaps.length, week + 1);
  assert.ok(snaps[0].table.every(x => x.games === 0));
  for (const s of snaps) {
    assert.equal(s.table.reduce((n, x) => n + x.games, 0), s.week * 12);
    assert.equal(s.table.reduce((n, x) => n + x.wins, 0), s.week * 6);
  }
  // Once proven, never un-proven.
  for (let k = 1; k < snaps.length; k++) for (const id of Object.keys(snaps[k].verdicts)) {
    if (snaps[k - 1].verdicts[id].playoff !== 'alive') assert.equal(snaps[k].verdicts[id].playoff, snaps[k - 1].verdicts[id].playoff);
  }
  const last = snaps[snaps.length - 1];
  // Mid-season the engine brute-forces the remaining games ('exact'); once the
  // last regular-season week is played there is nothing left to check ('final').
  assert.equal(last.method, week >= current.regular_season_weeks ? 'final' : 'exact');
  // Nobody below a clinched team is clinched with fewer wins than an eliminated team, etc.
  for (const x of last.table) if (last.verdicts[x.ownerId].playoff === 'eliminated')
    assert.ok(x.seed > 6, `${x.teamName} eliminated while holding a playoff seed`);
  const events = E.buildEvents(games, snaps, r);
  const high = Math.max(...games.filter(g => g.completed).flatMap(g => [g.home_score, g.away_score]));
  assert.ok(events.some(e => e.kind === 'season-high' && e.fact.includes(String(high).replace(/\.?0+$/, ''))));
});

test('real data: the stock index averages exactly 100 every week', { skip: !haveData }, () => {
  const season = current.season, r = { playoffTeams: 6, byes: 2, divisions: null, headToHead: true, regularSeasonWeeks: 14 };
  const games = E.regularGames(matchups, season, r), ids = current.standings.map(s => s.owner_id);
  const series = E.stockIndex(games, current.standings.map(s => ({ ownerId: s.owner_id, teamName: s.team_name })), regularWeek());
  assert.equal(series.length, regularWeek());
  for (const p of series) assert.ok(Math.abs(ids.reduce((s, id) => s + p[id], 0) / ids.length - 100) < 0.02);
  const m = E.movers(series, ids, 3);
  assert.equal(m.length, ids.length);
  assert.ok(m[0].change >= m[m.length - 1].change);
});

test('league rules in the simulator: a division winner always gets the bye when results are forced', () => {
  const standings = ['a', 'b', 'c', 'd'].map((id, i) => ({ owner_id: id, team_name: id, wins: [5, 4, 3, 1][i], ties: 0, points_for: 100 }));
  const g = [{ matchup_id: 'x', season: 2026, week: 9, game_type: 'regular', completed: false, is_bye: false, home_owner_id: 'a', away_owner_id: 'b' },
    { matchup_id: 'y', season: 2026, week: 9, game_type: 'regular', completed: false, is_bye: false, home_owner_id: 'c', away_owner_id: 'd' }];
  const picture = { season: 2026, playoff_teams: 3, byes: 2, teams: standings.map(s => ({ owner_id: s.owner_id, model: { mean: 100, sd: 20 } })) };
  const rules = { divisions: { a: 0, b: 0, c: 1, d: 1 }, headToHead: true, completed: [], byes: 2 };
  const rows = S.simulateScenario(standings, g, picture, { x: 'HOME', y: 'AWAY' }, 200, rules);
  const by = Object.fromEntries(rows.map(r => [r.ownerId, r]));
  // c and d finish 3–4 vs 2–5... d (2 wins) < c (3 wins): c wins division 1 and takes a bye ahead of 4-win b.
  assert.equal(by.c.bye, 1); assert.equal(by.a.bye, 1); assert.equal(by.b.bye, 0); assert.equal(by.b.odds, 1);
  // Without rules the old wins-then-points order gives b the second seed.
  const legacy = Object.fromEntries(S.simulateScenario(standings, g, picture, { x: 'HOME', y: 'AWAY' }, 200).map(r => [r.ownerId, r]));
  assert.equal(legacy.b.seeds[1], 1);
});
