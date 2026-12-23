import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { bracketHeadline, buildBracket, buildFullBracket, postseasonRound, seedOrder, sideGames, teamRoad } from '../src/lib/bracket.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), 'utf8'));
const index = existsSync(new URL('../../data/seasons.json', import.meta.url)) ? read('seasons.json') : [];

test('standard seed order', () => {
  assert.deepEqual(seedOrder(8), [1, 8, 4, 5, 2, 7, 3, 6]);
  assert.deepEqual(seedOrder(4), [1, 4, 2, 3]);
});

test('every finished season: the bracket final crowns the champion on record', { skip: !index.length }, () => {
  for (const entry of index) {
    const season = read(`seasons/${entry.season}.json`);
    const b = buildBracket(season);
    assert.ok(b, `${entry.season} has a bracket`);
    const finished = b.rounds.at(-1).slots[0].status === 'final';
    if (!finished) continue;
    assert.equal(b.champion?.owner_id, season.champion?.owner_id, `${entry.season} champion`);
    assert.equal(b.runnerUp?.owner_id, season.runner_up?.owner_id, `${entry.season} runner-up`);
    assert.equal(b.alive.length, 0);
    for (const round of b.rounds) for (const slot of round.slots) assert.ok(['final', 'bye'].includes(slot.status), `${entry.season} ${round.name} slot ${slot.index} is ${slot.status}`);
  }
});

test('mid-playoffs: winners move on, losers drop out, the final waits', () => {
  const g = (id, week, h, a, hs, as, winner, extra = {}) => ({
    matchup_id: id, week, playoff_tier: 'WINNERS_BRACKET', game_type: 'playoff', is_bye: false,
    completed: winner === 'HOME' || winner === 'AWAY', winner,
    home_owner_id: h, away_owner_id: a, home_team_name: h.toUpperCase(), away_team_name: a?.toUpperCase() ?? null,
    home_score: hs, away_score: as, ...extra,
  });
  const standings = ['a', 'b', 'c', 'd', 'e', 'f'].map((o, i) => ({ owner_id: o, team_name: o.toUpperCase(), playoff_seed: i + 1 }));
  const season = {
    season: 2026, meta: { regular_season_weeks: 14, playoff_team_count: 6 }, standings,
    bracket: { has_playoffs: true, rounds: [
      { week: 15, games: [
        g('b1', 15, 'a', null, null, null, 'BYE', { is_bye: true }), g('b2', 15, 'b', null, null, null, 'BYE', { is_bye: true }),
        g('r1', 15, 'c', 'f', 111.6, 174.35, 'AWAY'), g('r2', 15, 'd', 'e', 99.95, 114, 'AWAY'),
        { ...g('5th', 15, 'g', 'h', 1, 2, 'AWAY'), playoff_tier: 'LOSERS_CONSOLATION_LADDER', game_type: 'consolation' },
      ] },
      { week: 16, games: [g('s1', 16, 'a', 'e', 0, 0, 'UNDECIDED'), g('s2', 16, 'b', 'f', 0, 0, 'UNDECIDED')] },
    ] },
  };
  const b = buildBracket(season);
  assert.deepEqual(b.rounds.map((r) => r.name), ['Round 1', 'Semifinals', 'Championship']);
  assert.deepEqual(b.rounds[0].slots.map((s) => s.status), ['bye', 'final', 'bye', 'final']);
  assert.deepEqual(b.rounds[1].slots.map((s) => [s.top?.seed, s.bottom?.seed]), [[1, 5], [2, 6]]);
  assert.equal(b.rounds[2].slots[0].status, 'tbd');
  assert.deepEqual(b.rounds[2].slots[0].from, ['Winner of 1 vs 5', 'Winner of 2 vs 6']);
  assert.deepEqual(b.alive.map((t) => t.seed), [1, 2, 5, 6]);
  assert.deepEqual(b.eliminated, { c: 'Round 1', d: 'Round 1' });
  assert.equal(b.champion, null);
  assert.equal(b.currentRound, 'Semifinals');
  assert.equal(sideGames(season, 15).length, 1);
  assert.equal(bracketHeadline(b), 'Four teams left. Two wins from a title.');
  // During Round 1 the byes are a win closer than everyone else.
  const r1 = structuredClone(season);
  r1.bracket.rounds[0].games = r1.bracket.rounds[0].games.map((x) => (x.is_bye ? x : { ...x, completed: false, winner: 'UNDECIDED' }));
  r1.bracket.rounds.pop();
  assert.equal(bracketHeadline(buildBracket(r1)), 'Six teams left. Three weeks to a title.');

  // Each team's road: byes, wins, losses and what's left.
  const top = teamRoad(b, 'a');
  assert.deepEqual(top.steps.map((s) => s.result), ['bye', 'next', 'later']);
  assert.equal(top.steps[1].opponent.owner_id, 'e');
  assert.equal(top.steps[2].waitingOn, 'Winner of 2 vs 6');
  assert.equal(top.winsToTitle, 2);
  const upset = teamRoad(b, 'f');
  assert.deepEqual(upset.steps.map((s) => s.result), ['won', 'next', 'later']);
  assert.equal(upset.steps[0].opponent.owner_id, 'c');
  assert.equal(upset.steps[2].waitingOn, 'Winner of 1 vs 5');
  const gone = teamRoad(b, 'd');
  assert.equal(gone.status, 'out');
  assert.equal(gone.outRound, 'Round 1');
  assert.deepEqual(gone.steps.map((s) => s.result), ['lost']);
  assert.equal(teamRoad(b, 'g'), null, 'consolation teams have no title road');

  // Mid-week refresh: points on the board show as live, not final.
  season.bracket.rounds[1].games[0].home_score = 61.2;
  const live = buildBracket(season).rounds[1].slots[0];
  assert.equal(live.status, 'scheduled');
  assert.equal(live.top.live, 61.2);
  assert.equal(live.top.score, null);
  season.bracket.rounds[1].games[0].home_score = 0;

  // Semis played, final not on ESPN yet: both finalists already show.
  season.bracket.rounds[1].games = [g('s1', 16, 'a', 'e', 120, 130, 'AWAY'), g('s2', 16, 'b', 'f', 140, 100, 'HOME')];
  const after = buildBracket(season);
  assert.equal(after.rounds[2].slots[0].status, 'set');
  assert.deepEqual([after.rounds[2].slots[0].top.owner_id, after.rounds[2].slots[0].bottom.owner_id], ['e', 'b']);
  assert.deepEqual(after.alive.map((t) => t.owner_id), ['b', 'e']);
  assert.equal(bracketHeadline(after), 'B vs E for the title');
  assert.equal(teamRoad(after, 'b').steps[2].opponent.owner_id, 'e');

  season.bracket.rounds.push({ week: 17, games: [g('f', 17, 'b', 'e', 150, 120, 'HOME')] });
  const done = buildBracket(season);
  assert.equal(bracketHeadline(done), 'B win the 2026 title');
  assert.equal(teamRoad(done, 'b').status, 'champion');
  assert.equal(teamRoad(done, 'e').outRound, 'Championship');
});

test('no bracket for a season without playoff settings or games', () => {
  assert.equal(buildBracket(null), null);
  assert.equal(buildBracket({ meta: {}, bracket: { rounds: [] } }), null);
});

test('postseason round names by week', () => {
  assert.deepEqual([14, 15, 16, 17, 18].map((w) => postseasonRound(w, 14, 6)), [null, 'Round 1', 'Semifinals', 'Championship', null]);
  assert.equal(postseasonRound(14, 13, 6), 'Round 1');
  assert.equal(postseasonRound(15, null, 6), null);
});

test('every season: the full board puts every team somewhere', { skip: !index.length }, () => {
  for (const entry of index) {
    const season = read(`seasons/${entry.season}.json`);
    const b = buildFullBracket(season);
    assert.ok(b, `${entry.season} has a board`);
    const first = b.weeks[0];
    const owners = new Set([...first.title, ...first.placement, ...first.ladder].flatMap((s) => [s.top?.owner_id, s.bottom?.owner_id]).filter(Boolean));
    assert.equal(owners.size, season.standings.length, `${entry.season}: all ${season.standings.length} teams appear in ${first.name}`);
    for (const w of b.weeks) for (const s of w.placement) assert.ok(['3rd place', '5th place', 'Placement'].includes(s.stage), `${entry.season} wk${w.week} placement named ${s.stage}`);
    if (b.finish) assert.deepEqual(b.finish.map((f) => f.place), season.standings.map((_, i) => i + 1));
  }
});

test('2026 after Round 1: ladder winners shown, 3rd place waits on the semis', { skip: !index.length }, () => {
  const b = buildFullBracket(read('seasons/2026.json'));
  if (!b || b.currentWeek !== 16) return; // only meaningful on the Week 16 snapshot
  const r1 = b.weeks[0];
  assert.equal(r1.ladder.length, 3);
  assert.ok(r1.ladder.every((s) => s.status === 'final' && s.winner));
  const final = b.weeks[2];
  assert.equal(final.placement[0].stage, '3rd place');
  assert.deepEqual(final.placement[0].from, ['Loser of 1 vs 5', 'Loser of 2 vs 6']);
  assert.equal(final.ladderPending, 3);
});

test('every season: every title team has a road that ends where the bracket says', { skip: !index.length }, () => {
  for (const entry of index) {
    const b = buildBracket(read(`seasons/${entry.season}.json`));
    if (!b) continue;
    for (const slot of b.rounds[0].slots) for (const t of [slot.top, slot.bottom]) {
      if (!t) continue;
      const road = teamRoad(b, t.owner_id);
      assert.ok(road, `${entry.season} ${t.owner_id}`);
      assert.equal(road.outRound ?? null, b.eliminated[t.owner_id] ?? null, `${entry.season} ${t.owner_id} out round`);
      if (b.champion?.owner_id === t.owner_id) assert.equal(road.status, 'champion');
    }
  }
});

test('3rd-place placeholder starts with no score', () => {
  const g = (id, week, h, a, hs, as, winner, tier = 'WINNERS_BRACKET', extra = {}) => ({
    matchup_id: id, week, playoff_tier: tier, game_type: 'playoff', is_bye: false, completed: winner === 'HOME' || winner === 'AWAY', winner,
    home_owner_id: h, away_owner_id: a, home_team_name: h, away_team_name: a, home_score: hs, away_score: as, ...extra,
  });
  const standings = ['a', 'b', 'c', 'd', 'e', 'f'].map((o, i) => ({ owner_id: o, team_name: o, playoff_seed: i + 1 }));
  const season = { season: 2026, meta: { regular_season_weeks: 14, playoff_team_count: 6 }, standings, bracket: { rounds: [
    { week: 15, games: [g('b1', 15, 'a', null, null, null, 'BYE', undefined, { is_bye: true }), g('b2', 15, 'b', null, null, null, 'BYE', undefined, { is_bye: true }),
      g('r1', 15, 'c', 'f', 100, 120, 'AWAY'), g('r2', 15, 'd', 'e', 100, 120, 'AWAY')] },
    { week: 16, games: [g('s1', 16, 'a', 'e', 118.3, 131.9, 'AWAY'), g('s2', 16, 'b', 'f', 112, 100, 'HOME')] },
  ] } };
  const third = buildFullBracket(season).weeks[2].placement[0];
  assert.equal(third.stage, '3rd place');
  assert.deepEqual([third.top.owner_id, third.bottom.owner_id], ['a', 'f']);
  assert.equal(third.top.score, null);
  assert.equal(third.bottom.score, null);
});
