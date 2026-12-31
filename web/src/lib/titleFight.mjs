// The story of a championship game, worked out from the league's own results:
// who is in it, what they've won before, and what this one decides.
// Plain JS so node tests can run it against every real season.

/** The title game, once both teams are known (or it's been played). Null before that. */
export function titleGame(bracket) {
  const final = bracket?.rounds?.at(-1)?.slots?.[0];
  if (!final?.top || !final?.bottom) return null;
  if (final.status === 'tbd' || final.status === 'bye') return null;
  return final;
}

/** First names, unless both finalists share one; then full names. */
export function callNames(a, b) {
  const first = (n) => (n || '').trim().split(/\s+/)[0] || '';
  return first(a).toLowerCase() === first(b).toLowerCase() ? [a, b] : [first(a), first(b)];
}

/**
 * Every past final that either finalist won, oldest first. `h2h` is the pair's
 * head-to-head record; it supplies the score when the two met in that final.
 */
export function pastTitles(seasons, a, b, current, h2h) {
  return (seasons ?? [])
    .filter((s) => s.season < current && [a, b].includes(s.champion?.owner_id))
    .sort((x, y) => x.season - y.season)
    .map((s) => {
      const winner = s.champion.owner_id;
      const loser = s.runner_up?.owner_id ?? null;
      const rematch = loser != null && [a, b].includes(loser);
      // The final is the pair's last playoff meeting of that season.
      const game = rematch
        ? (h2h?.meetings ?? []).filter((m) => m.season === s.season && m.game_type === 'playoff').sort((x, y) => y.week - x.week)[0] ?? null
        : null;
      const winnerIsLeft = h2h?.left_owner_id === winner;
      return {
        season: s.season, winner, loser, loserName: s.runner_up?.owner_name ?? null, rematch,
        score: game ? [winnerIsLeft ? game.left_score : game.right_score, winnerIsLeft ? game.right_score : game.left_score] : null,
      };
    });
}

const times = (n) => (n === 1 ? 'first' : n === 2 ? 'second' : n === 3 ? 'third' : n === 4 ? 'fourth' : `${n}th`);

/** One or two sentences on what the game means, before it's played. */
export function titleStory({ titles, a, b, names, season }) {
  const name = (id) => (id === a ? names[0] : names[1]);
  const count = (id) => titles.filter((t) => t.winner === id).length;
  const last = titles.filter((t) => t.season === season - 1)[0];
  const before = titles.filter((t) => t.season === season - 2)[0];
  const met = titles.filter((t) => t.rematch).at(-1);
  const out = [];
  if (last && before && last.winner !== before.winner) {
    out.push(`${name(before.winner)} won it all in ${before.season}${before.rematch ? `, beating ${name(before.loser)} in the final` : ''}. ${name(last.winner)} won it in ${last.season}${last.rematch ? `, beating ${name(last.loser)} in the final` : ''}.`);
  } else if (last) {
    out.push(`${name(last.winner)} is the defending champion.`);
    if (met && met !== last) out.push(`${name(met.winner)} beat ${name(met.loser)} in the ${met.season} final.`);
  } else if (met) {
    out.push(`A rematch of the ${met.season} final, which ${name(met.winner)} won.`);
  }
  const [x, y] = [count(a), count(b)];
  if (x === y) out.push(`The winner takes a ${times(x + 1)} title.`);
  else out.push(`${names[0]} is playing for a ${times(x + 1)} title, ${names[1]} for a ${times(y + 1)}.`);
  return out.join(' ');
}

/** The players who have scored the most as starters for `owner` this season. */
export function topPlayers(roster, players, owner, count = 3) {
  const totals = new Map();
  for (const r of roster ?? []) {
    if (r.owner_id === owner && r.started && r.points != null) totals.set(r.player_id, (totals.get(r.player_id) ?? 0) + r.points);
  }
  const byId = new Map((players ?? []).map((p) => [p.player_id, p]));
  return [...totals]
    .filter(([id]) => byId.has(id))
    .sort((x, y) => y[1] - x[1])
    .slice(0, count)
    .map(([id, points]) => ({ player: byId.get(id), points }));
}
