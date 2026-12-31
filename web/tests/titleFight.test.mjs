import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildBracket } from '../src/lib/bracket.mjs';
import { callNames, pastTitles, titleGame, titleStory, topPlayers } from '../src/lib/titleFight.mjs';

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), 'utf8'));
const seasons = read('seasons.json');
const h2h = read('head_to_head.json');
const A = 'tyler-kuiken', B = 'abhik-patel';
const pair = h2h[[A, B].sort().join('__')];

test('the title game only appears once both finalists are known', () => {
  assert.equal(titleGame(null), null);
  const slot = (status, top, bottom) => ({ rounds: [{ slots: [{ status, top, bottom }] }] });
  assert.equal(titleGame(slot('tbd', { owner_id: 'a' }, null)), null);
  for (const s of ['set', 'scheduled', 'final']) assert.ok(titleGame(slot(s, { owner_id: 'a' }, { owner_id: 'b' })), s);
});

test('every past season: the title game holds the champion and runner-up', () => {
  for (const s of seasons.filter((x) => x.champion)) {
    const g = titleGame(buildBracket(read(`seasons/${s.season}.json`)));
    assert.deepEqual([g.top.owner_id, g.bottom.owner_id].sort(), [s.champion.owner_id, s.runner_up.owner_id].sort(), String(s.season));
  }
});

test('Tyler and Abhik: one title each, and the 2024 final between them', () => {
  const titles = pastTitles(seasons, A, B, 2026, pair);
  assert.deepEqual(titles.map((t) => [t.season, t.winner, t.rematch, t.score]), [
    [2024, B, true, [174.5, 145.65]],
    [2025, A, false, null],
  ]);
  assert.equal(titleStory({ titles, a: A, b: B, names: ['Tyler', 'Abhik'], season: 2026 }),
    'Abhik won it all in 2024, beating Tyler in the final. Tyler won it in 2025. The winner takes a second title.');
});

test('stories for other finals', () => {
  const t = (season, winner, loser) => ({ season, winner, loser, rematch: ['a', 'b'].includes(loser), loserName: loser, score: null });
  const tell = (titles) => titleStory({ titles, a: 'a', b: 'b', names: ['Ann', 'Bo'], season: 2030 });
  assert.equal(tell([]), 'The winner takes a first title.');
  assert.equal(tell([t(2029, 'a', 'z')]), 'Ann is the defending champion. Ann is playing for a second title, Bo for a first.');
  assert.equal(tell([t(2027, 'b', 'a')]), 'A rematch of the 2027 final, which Bo won. Ann is playing for a first title, Bo for a second.');
  assert.equal(tell([t(2028, 'a', 'z'), t(2029, 'a', 'b')]), 'Ann is the defending champion. Ann is playing for a third title, Bo for a first.');
});

test('names and best players', () => {
  assert.deepEqual(callNames('Tyler Kuiken', 'Abhik Patel'), ['Tyler', 'Abhik']);
  assert.deepEqual(callNames('Dylan Williams', 'Dylan Turner'), ['Dylan Williams', 'Dylan Turner']);
  const roster = [
    { owner_id: 'a', week: 16, player_id: 1, started: true, points: 9 }, { owner_id: 'a', week: 16, player_id: 2, started: false, points: 40 },
    { owner_id: 'a', week: 16, player_id: 3, started: true, points: 22 }, { owner_id: 'a', week: 15, player_id: 1, started: true, points: 50 },
  ];
  const players = [1, 2, 3].map((player_id) => ({ player_id, name: `P${player_id}` }));
  assert.deepEqual(topPlayers(roster, players, 'a').map((x) => [x.player.name, x.points]), [['P1', 59], ['P3', 22]]);
  assert.deepEqual(topPlayers(null, null, 'a'), []);
});

test('the published pick is for the real title game and adds up', () => {
  const pick = read('title_prediction.json');
  if (!pick) return; // before both finalists are known
  const game = titleGame(buildBracket(read(`seasons/${pick.season}.json`)));
  assert.equal(pick.matchup_id, game.matchup_id);
  assert.deepEqual(pick.teams.map((t) => t.owner_id).sort(), [game.top.owner_id, game.bottom.owner_id].sort());
  assert.ok(Math.abs(pick.teams[0].win_prob + pick.teams[1].win_prob - 1) < 0.0011);
});
