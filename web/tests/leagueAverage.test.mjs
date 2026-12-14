import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/leagueAverage.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } });
const { leagueAverageStandings } = await import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);

const row = (owner_id, wins, losses, ties, vs_avg_wins, vs_avg_losses, points_for) =>
  ({ owner_id, team_name: owner_id, wins, losses, ties, vs_avg_wins, vs_avg_losses, points_for });

test('total record adds league record and vs-average record', () => {
  const [r] = leagueAverageStandings([row('a', 11, 2, 0, 5, 8, 1500)]);
  assert.equal(r.record, '11-2');
  assert.equal(r.vs_avg_record, '5-8');
  assert.equal(r.total_record, '16-10');
});

test('ties stay in the total and count half', () => {
  const [r] = leagueAverageStandings([row('a', 7, 5, 1, 6, 7, 1400)]);
  assert.equal(r.total_record, '13-12-1');
  assert.equal(r.total_win_pct, 13.5 / 26);
});

test('ranked by total win %, then points for', () => {
  const out = leagueAverageStandings([
    row('low', 3, 10, 0, 6, 7, 1300),
    row('tieLessPts', 8, 5, 0, 9, 4, 1500),
    row('tieMorePts', 9, 4, 0, 8, 5, 1600),
  ]);
  assert.deepEqual(out.map((r) => r.owner_id), ['tieMorePts', 'tieLessPts', 'low']);
  assert.deepEqual(out.map((r) => r.rank), [1, 2, 3]);
});

test('matches the published 2026 data: totals equal the sum of both records', () => {
  const data = JSON.parse(readFileSync(new URL('../../data/current.json', import.meta.url), 'utf8'));
  const out = leagueAverageStandings(data.standings);
  assert.equal(out.length, data.standings.length);
  for (const r of out) {
    const s = data.standings.find((x) => x.owner_id === r.owner_id);
    assert.equal(r.total_wins, s.wins + s.vs_avg_wins);
    assert.equal(r.total_losses, s.losses + s.vs_avg_losses);
    // every team has one vs-average game per league game
    assert.equal(s.vs_avg_wins + s.vs_avg_losses, s.wins + s.losses + s.ties);
  }
});
