import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { sceneCopy, num, ordinal, dash, ARCHETYPES, BADGES, badgeValue } from '../src/features/wrapped/copy.mjs';

const file = new URL('../../data/wrapped/2026.json', import.meta.url);
const wrapped = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : null;
const BAD = /undefined|NaN|null|\[object|Infinity/;

test('number helpers', () => {
  assert.equal(num(1758.6), '1,758.6');
  assert.equal(num(12), '12');
  assert.equal(num(0.65, 2), '0.65');
  assert.equal(num(null), '–');
  assert.deepEqual([1, 2, 3, 4, 11, 12, 13, 21, 22, 101].map(ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '101st']);
  assert.equal(dash('12-2'), '12–2');
});

test('every manager card the pipeline can hand out has words and a badge', () => {
  const py = readFileSync(new URL('../../pipeline/wrapped.py', import.meta.url), 'utf8');
  const keys = [...py.match(/ARCHETYPE_KEYS = \(([^)]*)\)/)[1].matchAll(/"([a-z_]+)"/g)].map((m) => m[1]);
  assert.ok(keys.length >= 18, 'found the card list');
  const objects = readFileSync(new URL('../src/features/wrapped/objects.tsx', import.meta.url), 'utf8');
  for (const key of keys) {
    assert.ok(ARCHETYPES[key]?.label && ARCHETYPES[key]?.blurb, `words for ${key}`);
    assert.match(objects, new RegExp(`\\n  ${key}: \\{`), `badge for ${key}`);
  }
  const labels = Object.values(ARCHETYPES).map((a) => a.label);
  assert.equal(new Set(labels).size, labels.length, 'card names are unique');
  for (const key of ['most_points', 'fewest_points', 'most_points_against', 'highest_week', 'lowest_week', 'most_consistent', 'wildest', 'most_crowns', 'most_basements', 'most_bench_regret', 'best_lineups', 'most_150', 'draft_loyalist', 'waiver_hawk'])
    assert.ok(BADGES[key], key);
});

test('real data: every scene of every wrap reads cleanly', { skip: !wrapped }, () => {
  for (const owner of Object.values(wrapped.owners)) {
    for (const type of owner.scenes) {
      const copy = sceneCopy(type, owner.data[type] ?? {}, owner);
      for (const part of ['title', 'body', 'note']) {
        assert.equal(typeof copy[part], 'string', `${owner.owner_id} ${type} ${part}`);
        assert.doesNotMatch(copy[part], BAD, `${owner.owner_id} ${type} ${part}: ${copy[part]}`);
      }
      if (type !== 'letter') assert.ok(copy.title.length > 0, `${owner.owner_id} ${type} has a title`);
    }
    for (const b of owner.data.badges?.badges ?? []) assert.doesNotMatch(badgeValue(b.key, b.value), BAD);
  }
});

test('real data: every wrap opens with the letter and ends with the share card', { skip: !wrapped }, () => {
  assert.equal(Object.keys(wrapped.owners).length, wrapped.order.length);
  for (const owner of Object.values(wrapped.owners)) {
    assert.deepEqual(owner.scenes.slice(0, 2), ['letter', 'opener']);
    assert.equal(owner.scenes.at(-1), 'share');
  }
});
