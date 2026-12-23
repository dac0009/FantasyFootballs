// The title bracket, rebuilt from a season's postseason games.
// Plain JS so node tests can run it against every real season.
//
// The league plays a fixed bracket: seeds sit in the standard positions
// (1 v 8, 4 v 5, 3 v 6, 2 v 7 for eight slots) and the top seeds get byes
// when there are fewer teams than slots. That fixed shape is what lets us
// draw rounds ESPN hasn't scheduled yet ("Winner of 1 vs 5").

const WINNERS = 'WINNERS_BRACKET';

/** Standard bracket order of seeds for `size` slots: [1, 8, 4, 5, 2, 7, 3, 6]. */
export function seedOrder(size) {
  let order = [1];
  while (order.length < size) {
    const n = order.length * 2;
    order = order.flatMap((s) => [s, n + 1 - s]);
  }
  return order;
}

export function roundName(roundsLeft) {
  if (roundsLeft === 0) return 'Championship';
  if (roundsLeft === 1) return 'Semifinals';
  return 'Round 1';
}

function side(game, which, seedOf) {
  const owner = game[`${which}_owner_id`];
  if (!owner) return null;
  return {
    owner_id: owner,
    team_name: (game[`${which}_team_name`] || '').replace(/\s+/g, ' ').replace(/^[•·.\s-]+/, '').trim(),
    seed: game[`${which}_seed`] ?? seedOf.get(owner) ?? null,
    score: game.completed ? game[`${which}_score`] : null,
    // Points on the board for a game ESPN hasn't finished (a mid-week refresh).
    live: !game.completed && Number(game[`${which}_score`]) > 0 ? game[`${which}_score`] : null,
  };
}

/**
 * Build the bracket for one season payload (data/seasons/<year>.json).
 * Returns null when the season has no title bracket.
 */
export function buildBracket(season) {
  const meta = season?.meta ?? {};
  const regular = meta.regular_season_weeks;
  const teams = meta.playoff_team_count;
  const games = (season?.bracket?.rounds ?? []).flatMap((r) => r.games);
  const winners = games.filter((g) => g.playoff_tier === WINNERS);
  if (!regular || !teams || teams < 2 || !winners.length) return null;

  const roundsCount = Math.ceil(Math.log2(teams));
  const size = 2 ** roundsCount;
  const order = seedOrder(size);
  const slotOfSeed = new Map(order.map((s, i) => [s, Math.floor(i / 2)]));
  const seedOf = new Map();
  for (const s of season.standings ?? []) if (s.playoff_seed != null) seedOf.set(s.owner_id, s.playoff_seed);
  for (const g of winners) {
    if (g.home_owner_id && g.home_seed != null) seedOf.set(g.home_owner_id, g.home_seed);
    if (g.away_owner_id && g.away_seed != null) seedOf.set(g.away_owner_id, g.away_seed);
  }
  const titleWeek = regular + roundsCount;

  const rounds = [];
  for (let r = 0; r < roundsCount; r++) {
    const week = regular + 1 + r;
    const slots = Array.from({ length: size / 2 ** (r + 1) }, (_, i) => ({ index: i, week, status: 'tbd', top: null, bottom: null, winner: null, matchup_id: null, from: null }));
    for (const g of winners.filter((x) => x.week === week)) {
      const home = side(g, 'home', seedOf), away = side(g, 'away', seedOf);
      const anchor = home?.seed ?? away?.seed;
      if (anchor == null || !slotOfSeed.has(anchor)) continue;
      const slot = slots[slotOfSeed.get(anchor) >> r];
      if (!slot) continue;
      const pair = [home, away].filter(Boolean).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99));
      slot.top = pair[0] ?? null;
      slot.bottom = pair[1] ?? null;
      slot.matchup_id = g.matchup_id;
      if (g.is_bye) {
        slot.status = 'bye';
        slot.winner = slot.top?.owner_id ?? null;
      } else if (g.completed) {
        slot.status = 'final';
        slot.winner = g.winner === 'HOME' ? home?.owner_id : g.winner === 'AWAY' ? away?.owner_id : null;
      } else {
        slot.status = 'scheduled';
      }
    }
    rounds.push({ week, name: roundName(roundsCount - 1 - r), slots });
  }

  // Round 1 slots with no game at all are byes for the better seed (ESPN
  // sometimes omits bye rows); fill them from the seeds.
  for (const slot of rounds[0].slots) {
    if (slot.status !== 'tbd') continue;
    const [a, b] = [order[slot.index * 2], order[slot.index * 2 + 1]];
    const real = [a, b].filter((s) => s <= teams);
    if (real.length === 1) {
      const owner = [...seedOf].find(([, s]) => s === real[0])?.[0];
      if (owner) {
        slot.status = 'bye';
        slot.top = { owner_id: owner, team_name: teamName(season, owner), seed: real[0], score: null };
        slot.winner = owner;
      }
    }
  }

  // Later rounds ESPN hasn't scheduled: fill in who is already through.
  for (let r = 1; r < rounds.length; r++) {
    for (const slot of rounds[r].slots) {
      const feeders = [rounds[r - 1].slots[slot.index * 2], rounds[r - 1].slots[slot.index * 2 + 1]];
      slot.from = feeders.map(describeSlot);
      if (slot.status !== 'tbd') continue;
      const through = feeders.map((f) => (f?.winner ? entrant(season, f, seedOf) : null));
      [slot.top, slot.bottom] = through;
      if (through[0] && through[1]) slot.status = 'set';
    }
  }

  const final = rounds[rounds.length - 1].slots[0];
  const champion = final.status === 'final' && final.winner ? entrantById(season, final.winner, seedOf) : null;
  const eliminated = new Map();
  rounds.forEach((round) => {
    for (const slot of round.slots) {
      if (slot.status !== 'final' || !slot.winner) continue;
      const loser = [slot.top, slot.bottom].find((t) => t && t.owner_id !== slot.winner);
      if (loser) eliminated.set(loser.owner_id, round.name);
    }
  });
  const field = [...seedOf].filter(([, s]) => s <= teams).sort((a, b) => a[1] - b[1]);
  const alive = field.filter(([o]) => !eliminated.has(o)).map(([o, s]) => ({ owner_id: o, seed: s, team_name: teamName(season, o) }));
  const current = rounds.find((r) => r.slots.some((s) => s.status === 'scheduled' || s.status === 'set' || s.status === 'tbd')) ?? null;

  return {
    season: season.season,
    titleWeek,
    teams,
    rounds,
    champion,
    runnerUp: champion ? entrantById(season, [final.top, final.bottom].find((t) => t && t.owner_id !== champion.owner_id)?.owner_id, seedOf) : null,
    alive: champion ? [] : alive,
    eliminated: Object.fromEntries(eliminated),
    currentRound: champion ? null : current?.name ?? null,
    currentWeek: champion ? null : current?.week ?? null,
  };
}

function teamName(season, owner) {
  const row = (season.standings ?? []).find((s) => s.owner_id === owner);
  return (row?.team_name || owner).replace(/\s+/g, ' ').replace(/^[•·.\s-]+/, '').trim();
}

function entrantById(season, owner, seedOf) {
  if (!owner) return null;
  return { owner_id: owner, team_name: teamName(season, owner), seed: seedOf.get(owner) ?? null, score: null };
}

function entrant(season, slot, seedOf) {
  return entrantById(season, slot.winner, seedOf);
}

function describeSlot(slot) {
  if (!slot) return null;
  if (slot.winner && (slot.status === 'final' || slot.status === 'bye')) return null;
  const seeds = [slot.top?.seed, slot.bottom?.seed].filter((s) => s != null);
  return seeds.length === 2 ? `Winner of ${seeds[0]} vs ${seeds[1]}` : 'Winner of the game above';
}

/** Postseason games outside the title bracket that are being played in `week`. */
export function sideGames(season, week) {
  const games = (season?.bracket?.rounds ?? []).flatMap((r) => r.games);
  return games.filter((g) => g.week === week && g.playoff_tier !== WINNERS && !g.is_bye);
}

const LADDER = 'LOSERS_CONSOLATION_LADDER';
const PLACEMENT = 'WINNERS_CONSOLATION_LADDER';

function gameSlot(g, seedOf, stage) {
  const home = side(g, 'home', seedOf), away = side(g, 'away', seedOf);
  const pair = [home, away].filter(Boolean).sort((a, b) => (a.seed ?? 99) - (b.seed ?? 99));
  return {
    week: g.week,
    matchup_id: g.matchup_id,
    stage: stage ?? g.stage ?? null,
    status: g.completed ? 'final' : 'scheduled',
    top: pair[0] ?? null,
    bottom: pair[1] ?? null,
    winner: g.completed ? (g.winner === 'HOME' ? home?.owner_id : g.winner === 'AWAY' ? away?.owner_id : null) : null,
    from: null,
  };
}

/** 3rd place (semifinal losers) or 5th place (Round 1 losers), from who went out where. */
function placementStage(g, eliminated) {
  const rounds = new Set([eliminated[g.home_owner_id], eliminated[g.away_owner_id]]);
  if (rounds.size === 1 && rounds.has('Semifinals')) return '3rd place';
  // Only a true 5th-place game when exactly two teams went out in Round 1
  // (the 6-team format); 2019's 8-team ladder had four.
  const roundOneOut = Object.values(eliminated).filter((r) => r === 'Round 1').length;
  if (rounds.size === 1 && rounds.has('Round 1') && roundOneOut === 2) return '5th place';
  return 'Placement';
}

/**
 * The whole postseason, all teams: the title bracket, the placement games
 * (3rd and 5th) and the consolation ladder for everyone who missed out,
 * laid out week by week.
 */
export function buildFullBracket(season) {
  const title = buildBracket(season);
  if (!title) return null;
  const games = (season?.bracket?.rounds ?? []).flatMap((r) => r.games);
  const seedOf = new Map();
  for (const s of season.standings ?? []) if (s.playoff_seed != null) seedOf.set(s.owner_id, s.playoff_seed);
  for (const g of games) {
    if (g.home_owner_id && g.home_seed != null) seedOf.set(g.home_owner_id, g.home_seed);
    if (g.away_owner_id && g.away_seed != null) seedOf.set(g.away_owner_id, g.away_seed);
  }
  const ladderTeams = [...seedOf.values()].filter((s) => s > title.teams).length;
  const semis = title.rounds.length >= 2 ? title.rounds[title.rounds.length - 2] : null;

  const weeks = title.rounds.map((round) => {
    const placement = games.filter((g) => g.week === round.week && g.playoff_tier === PLACEMENT && !g.is_bye)
      .map((g) => gameSlot(g, seedOf, g.stage ?? placementStage(g, title.eliminated)));
    // The 3rd-place game: drawn from the semifinals before ESPN lists it.
    if (round.name === 'Championship' && semis && !placement.some((p) => p.stage === '3rd place')) {
      const losers = semis.slots.map((s) => {
        const loser = s.status === 'final' ? [s.top, s.bottom].find((t) => t && t.owner_id !== s.winner) : null;
        // A fresh game: drop the semifinal score the loser carries.
        return loser ? { ...loser, score: null, live: null } : null;
      });
      placement.unshift({
        week: round.week, matchup_id: null, stage: '3rd place', status: losers.every(Boolean) ? 'set' : 'tbd',
        top: losers[0], bottom: losers[1], winner: null,
        from: semis.slots.map((s) => [s.top?.seed, s.bottom?.seed].every((x) => x != null) ? `Loser of ${s.top.seed} vs ${s.bottom.seed}` : 'Semifinal loser'),
      });
    }
    const ladder = games.filter((g) => g.week === round.week && g.playoff_tier === LADDER && !g.is_bye)
      .map((g) => gameSlot(g, seedOf, 'Consolation'))
      .sort((a, b) => (a.top?.seed ?? 99) - (b.top?.seed ?? 99));
    return {
      week: round.week,
      name: round.name,
      title: round.slots,
      placement: placement.sort((a, b) => (a.stage === '3rd place' ? -1 : 0) - (b.stage === '3rd place' ? -1 : 0)),
      ladder,
      ladderPending: ladder.length ? 0 : Math.floor(ladderTeams / 2),
    };
  });

  const ranks = (season.standings ?? []).filter((s) => s.final_rank);
  const finish = ranks.length === (season.standings ?? []).length && ranks.length
    ? ranks.slice().sort((a, b) => a.final_rank - b.final_rank).map((s) => ({ place: s.final_rank, owner_id: s.owner_id, team_name: teamName(season, s.owner_id), seed: seedOf.get(s.owner_id) ?? null }))
    : null;

  return { ...title, weeks, ladderTeams, finish };
}

/** Round 1, Semifinals or Championship for a postseason week; null in the regular season. */
export function postseasonRound(week, regularWeeks, playoffTeams) {
  if (!week || !regularWeeks || !playoffTeams || week <= regularWeeks) return null;
  const rounds = Math.ceil(Math.log2(playoffTeams));
  const left = regularWeeks + rounds - week;
  return left < 0 ? null : roundName(left);
}

/**
 * One team's road through the title bracket: the slot it holds in each
 * round (index into round.slots), how each step went, and where it ends.
 * Teams outside the title bracket get null.
 */
export function teamRoad(bracket, ownerId) {
  if (!bracket || !ownerId) return null;
  const first = bracket.rounds[0]?.slots.findIndex((s) => s.top?.owner_id === ownerId || s.bottom?.owner_id === ownerId);
  if (first == null || first < 0) return null;
  const steps = [];
  let out = null;
  bracket.rounds.forEach((round, r) => {
    const index = first >> r;
    const slot = round.slots[index];
    if (out != null) return;
    const mine = slot.top?.owner_id === ownerId ? slot.top : slot.bottom?.owner_id === ownerId ? slot.bottom : null;
    const them = mine === slot.top ? slot.bottom : mine === slot.bottom ? slot.top : null;
    let result;
    if (slot.status === 'bye' && mine) result = 'bye';
    else if (slot.status === 'final' && mine) result = slot.winner === ownerId ? 'won' : slot.winner ? 'lost' : 'tied';
    else if (mine) result = 'next';
    else result = 'later';
    // Who they'd face while the other side is undecided.
    const other = !mine || !them ? (slot.from ?? [])[first >> (r - 1) === index * 2 ? 1 : 0] ?? null : null;
    steps.push({ round: round.name, week: round.week, index, result, me: mine, opponent: them, waitingOn: mine && them ? null : other });
    if (result === 'lost') out = r;
  });
  const isChamp = bracket.champion?.owner_id === ownerId;
  const seed = steps[0]?.me?.seed ?? null;
  return {
    owner_id: ownerId,
    seed,
    steps,
    outRound: out == null ? null : bracket.rounds[out].name,
    status: isChamp ? 'champion' : out != null ? 'out' : 'alive',
    winsToTitle: out == null && !isChamp ? steps.filter((s) => s.result === 'next' || s.result === 'later').length : 0,
  };
}

/** Headline for the playoffs, from the bracket alone. */
export function bracketHeadline(bracket) {
  if (!bracket) return null;
  if (bracket.champion) return `${bracket.champion.team_name} win the ${bracket.season} title`;
  const left = bracket.rounds.filter((r) => r.slots.some((s) => s.status !== 'final' && s.status !== 'bye')).length;
  if (bracket.currentRound === 'Championship') {
    const f = bracket.rounds[bracket.rounds.length - 1].slots[0];
    if (f.top && f.bottom) {
      const [a, b] = [f.top, f.bottom].sort((x, y) => (x.seed ?? 99) - (y.seed ?? 99));
      return `${a.team_name} vs ${b.team_name} for the title`;
    }
    return 'One game for the title';
  }
  const words = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  const teams = words[bracket.alive.length] ?? String(bracket.alive.length);
  // Byes mean teams can be different distances from the title; say wins
  // only when every team left needs the same number.
  const needs = new Set(bracket.alive.map((t) => teamRoad(bracket, t.owner_id)?.winsToTitle ?? left));
  if (needs.size === 1) {
    const n = [...needs][0];
    return `${teams} teams left. ${n === 1 ? 'One win' : `${words[n] ?? n} wins`} from a title.`;
  }
  return `${teams} teams left. ${words[left] ?? left} weeks to a title.`;
}
