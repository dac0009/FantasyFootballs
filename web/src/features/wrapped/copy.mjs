// Words for FFBFFL Wrapped. Half hype, half roast, always from the real numbers.
// Plain JS so node tests can import it directly (see tests/wrappedCopy.test.mjs).

export function firstName(name) {
  return String(name || '').trim().split(/\s+/)[0] || 'You';
}

/** 1758.6 -> "1,758.6"; 12 -> "12"; keeps at most `digits` decimals, drops trailing zeros. */
export function num(value, digits = 1) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return '–';
  const n = Number(value);
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

export function ordinal(n) {
  const v = Number(n);
  const s = ['th', 'st', 'nd', 'rd'], m = v % 100;
  return v + (s[(m - 20) % 10] || s[m] || s[0]);
}

export function pct(share) {
  return `${Math.round(Number(share) * 100)}%`;
}

export function dash(record) {
  return String(record || '').replace('-', '–');
}

const plural = (n, word, many = `${word}s`) => `${n} ${n === 1 ? word : many}`;
const listYears = (years) => years.length <= 1 ? String(years[0] ?? '') : `${years.slice(0, -1).join(', ')} and ${years[years.length - 1]}`;

export const ARCHETYPES = {
  lucky: { label: 'The Horseshoe', blurb: 'Wins you didn’t always earn, and a record that doesn’t care. Never apologize for the schedule.' },
  cursed: { label: 'The Black Cat', blurb: 'You scored enough to win more. The schedule kept sending you the one team that went off that week.' },
  juggernaut: { label: 'The Juggernaut', blurb: 'Most points, most problems for everyone else. Nobody wanted you on their calendar.' },
  boom_bust: { label: 'The Fireworks Show', blurb: 'Some weeks you lit up the sky. Some weeks the fuse fizzled on the launch pad.' },
  metronome: { label: 'The Metronome', blurb: 'Same score, every week, like clockwork. Boring to watch, annoying to play.' },
  overthinker: { label: 'The Overthinker', blurb: 'The points were on your roster. They were just on the wrong side of the line.' },
  savant: { label: 'The Lineup Savant', blurb: 'Start, sit, repeat, correctly. Nobody left fewer points on the bench.' },
  waiver_hawk: { label: 'The Waiver Hawk', blurb: 'Your draft was a suggestion. The real team came off the wire.' },
  draft_guru: { label: 'The Draft Day Prophet', blurb: 'You built it in August and rode it all season. No waiver wire required.' },
  closer: { label: 'The Closer', blurb: 'Down to the last Monday night snap, and somehow on the right side of it.' },
  heartbreak_kid: { label: 'The Heartbreak Kid', blurb: 'So many losses by single digits. Monday night was not your friend.' },
  free_fall: { label: 'The Free Fall', blurb: 'Last year you were up there. This year you checked how far down the stairs go.' },
  glow_up: { label: 'The Glow-Up', blurb: 'Whatever you changed since last year, keep doing it.' },
  grinder: { label: 'The Grinder', blurb: 'No gimmicks, no excuses. You showed up every week, set a lineup and ground out a winning record.' },
  treadmill: { label: 'The Treadmill', blurb: 'Same record as last year. Running hard, going nowhere, and somehow still out of breath.' },
  first_out: { label: 'The First One Out', blurb: 'One spot from the playoffs. Close enough to see the party through the window.' },
  long_winter: { label: 'The Long Winter', blurb: 'It got cold early and it stayed cold. Pack a coat for August.' },
  wild_card: { label: 'The Wild Card', blurb: 'No label fits you. Nobody knows what you\u2019ll do next, including you.' },
};

export const BADGES = {
  most_points: 'Most points scored',
  fewest_points: 'Fewest points scored',
  most_points_against: 'Most points scored against',
  highest_week: 'The highest single week',
  lowest_week: 'The lowest single week',
  most_consistent: 'Most consistent scorer',
  wildest: 'Wildest week-to-week swings',
  most_crowns: 'Most weeks as top scorer',
  most_basements: 'Most weeks as the lowest scorer',
  most_bench_regret: 'Most points left on the bench',
  best_lineups: 'Best lineup decisions',
  most_150: 'Most 150-point weeks',
  draft_loyalist: 'Most points from your own draft',
  waiver_hawk: 'Most points from players you didn’t draft',
};

export function badgeValue(key, value) {
  if (key === 'waiver_hawk') return pct(1 - value);
  if (['best_lineups', 'draft_loyalist'].includes(key)) return pct(value);
  if (['most_crowns', 'most_basements', 'most_150'].includes(key)) return plural(value, 'week');
  if (['most_consistent', 'wildest'].includes(key)) return `±${num(value)} a week`;
  return `${num(value)} pts`;
}

const playerLine = (p) => (p ? `${p.name}${p.position ? ` (${p.position})` : ''}` : 'nobody');

/**
 * Text for one owner scene: { title, body, note } where note is an optional
 * handwritten aside. Never returns undefined pieces.
 */
export function sceneCopy(type, d, owner) {
  const me = firstName(owner?.name);
  switch (type) {
    case 'opener': {
      const rec = dash(d.record);
      const pts = `${num(d.points_for)} points`;
      if (d.seed === 1) return { title: 'The No. 1 seed.', body: `${rec} and ${pts}. Week 15 is a bye. Everyone else plays while you sit back and watch.`, note: 'Top of the table' };
      if (d.bye) return { title: 'A first-round bye.', body: `${rec}, ${pts}, seed ${d.seed}. You skip a round while everyone else has to play their way in.`, note: 'Feet up for Week 15' };
      if (d.made_playoffs) return { title: `In. Seed ${d.seed}.`, body: `${rec}, ${pts}. Every playoff team starts from zero now.`, note: 'Ticket punched' };
      if (d.seed === d.playoff_teams + 1) return { title: 'One spot short.', body: `${rec}. Seventh place, the first team out. ${d.points_rank <= 6 ? `You even scored the ${ordinal(d.points_rank)}-most points.` : 'So close.'}`, note: 'First team out' };
      if (d.seed === d.league_size) return { title: `${ordinal(d.seed)} of ${d.league_size}.`, body: `${rec}. Dead last. We’re going to relive the whole thing anyway, ${me}.`, note: 'Somebody had to' };
      return { title: `${ordinal(d.seed)} place.`, body: `${rec}, ${pts}. No playoffs this year, but there were still moments worth remembering.`, note: 'Let’s rewind' };
    }
    case 'rollercoaster': {
      const b = d.best, w = d.worst;
      const crowns = d.crowns >= 2 ? ` Top score in the whole league ${plural(d.crowns, 'time')}.` : d.crowns === 1 ? ' Top score in the league once.' : '';
      return {
        title: 'Fourteen weeks, one ride.',
        body: `The peak: ${num(b.score)} in Week ${b.week}. The drop: ${num(w.score)} in Week ${w.week}. You beat the league’s median score ${plural(d.above_median, 'time')}.${crowns}`,
        note: w.score < 90 ? `Week ${w.week}, we don’t talk about it` : `Week ${b.week} was the good stuff`,
      };
    }
    case 'streak': {
      const wn = d.longest_win, ln = d.longest_loss;
      if (wn >= ln && wn >= 4) return { title: `${wn} straight wins.`, body: `For ${wn} weeks in a row, nobody could beat you. The rest of the league just had to watch.`, note: 'Hot streak' };
      if (ln >= 4) return { title: `${ln} straight losses.`, body: `Once the first one fell, the rest followed. ${ln} in a row before you stopped the slide.${wn >= 2 ? ` You did string ${wn} wins together once.` : ''}`, note: 'Timber' };
      return { title: 'Win some, lose some.', body: `Never more than ${plural(Math.max(wn, ln), 'game')} in a row either way. A week-to-week season.`, note: 'Steady-ish' };
    }
    case 'heartbreak': {
      const l = d.closest_loss, w = d.closest_win;
      if (l) {
        const close = l.margin < 1 ? 'Less than one point.' : l.margin < 3 ? 'One field goal flips it.' : l.margin < 6 ? 'One more touchdown flips it.' : 'Closer than it looks.';
        const extra = d.close_losses >= 2 ? ` And it wasn’t the only one: ${plural(d.close_losses, 'loss', 'losses')} by under 10.` : '';
        return { title: `Lost by ${num(l.margin, 2)}.`, body: `Week ${l.week} against ${l.opponent_team_name}: ${num(l.score, 2)} to ${num(l.opponent_score, 2)}. ${close}${extra}`, note: 'Still hurts' };
      }
      return { title: `Won by ${num(w.margin, 2)}.`, body: `Week ${w.week} against ${w.opponent_team_name}, ${num(w.score, 2)} to ${num(w.opponent_score, 2)}. The closest you came to a loss all year.`, note: 'Escaped' };
    }
    case 'mvp': {
      const m = d.mvp, r = d.ride_or_die;
      const ride = r.player_id === m.player_id
        ? `He started ${plural(m.weeks, 'week')}.`
        : `Ride or die: ${r.name} started ${plural(r.weeks, 'week')}.`;
      return { title: m.name, body: `${num(m.points)} points from your lineup, ${pct(m.share)} of everything you scored. ${ride}`, note: 'Your MVP' };
    }
    case 'draft': {
      const s = d.steal, b = d.bust;
      const parts = [];
      if (s) parts.push(`${s.name}, pick ${s.overall_pick}, scored like the ${ordinal(s.value_rank)}-best draft pick.`);
      if (b) parts.push(`${b.name} went in round ${b.round} and gave you ${num(b.season_points)} points.`);
      if (d.draft_share != null) parts.push(`${pct(d.draft_share)} of your lineup points came from players you drafted.`);
      return { title: s ? `The steal: ${s.name}.` : b ? `The bust: ${b.name}.` : 'Draft day.', body: parts.join(' ') || 'August felt like a long time ago.', note: s && b ? 'One hit, one miss' : s ? 'Highway robbery' : 'Draft day' };
    }
    case 'bench': {
      const p = d.painful_sit;
      const lead = d.rank === 1 ? 'The most in the league.' : `${ordinal(d.rank)}-most in the league.`;
      const sit = p ? ` Worst call: Week ${p.week}, ${p.benched.name} scored ${num(p.benched.points)} on your bench while ${p.started.name} gave you ${num(p.started.points)}.${p.would_have_flipped ? ' That swap wins the game.' : ''}` : '';
      const flips = d.lineup_losses.length >= 2 ? ` The right lineup wins ${plural(d.lineup_losses.length, 'game')} you lost.` : '';
      return { title: `${num(d.regret)} points on the bench.`, body: `${lead}${sit}${flips}`, note: d.rank <= 3 ? 'R.I.P.' : 'Gone, not forgotten' };
    }
    case 'luck': {
      const apr = dash(d.all_play_record);
      if (d.schedule_luck >= 1.5) return { title: 'The schedule loved you.', body: `You went ${dash(d.record)}. Against every team, every week, your scores go ${apr}. That’s ${num(d.schedule_luck)} more wins than your points earned.`, note: 'Lucky' };
      if (d.schedule_luck <= -1.5) return { title: 'The schedule hated you.', body: `You went ${dash(d.record)}, but your scores were worth ${num(d.expected_wins)} wins. Against every team, every week: ${apr}. Opponents scored ${num(d.points_against)} against you.`, note: 'Robbed' };
      return { title: 'You got what you earned.', body: `${dash(d.record)} for real, ${apr} against everyone every week. Luck mostly stayed out of it.`, note: 'Fair and square' };
    }
    case 'name_game': {
      const n = d.names, first = n[0], last = n[n.length - 1];
      const back = n.slice(0, -1).some((x) => x.name.toLowerCase() === last.name.toLowerCase());
      return { title: `${n.length} names, one owner.`, body: back ? `Started as ${first.name}. Tried other names. Came back to ${last.name}.` : `From ${first.name} in ${first.first_season} to ${last.name} today.`, note: 'Previously known as' };
    }
    case 'time_machine': {
      const f = d.first, c = d.career;
      const pick = f.first_pick ? ` Your first pick ever: ${playerLine(f.first_pick)}.` : '';
      const titles = c.championships ? ` and ${plural(c.championships, 'title')}` : '';
      return { title: `Back to ${d.first_season}.`, body: `${f.team_name} went ${dash(f.record)}.${pick} ${d.seasons_played} seasons later: ${dash(c.record)} all-time, ${plural(c.playoff_appearances, 'playoff trip')}${titles}.`, note: 'Rewind' };
    }
    case 'trophies': {
      const thirds = d.thirds ?? [];
      const podium = [
        d.runner_ups.length ? `second in ${listYears(d.runner_ups)}` : '',
        thirds.length ? `third in ${listYears(thirds)}` : '',
      ].filter(Boolean);
      if (d.titles.length) {
        const since = d.seasons_since_title === 1 ? 'The last one was just a year ago.' : `The last one was ${d.seasons_since_title} seasons ago.`;
        const also = podium.length ? ` You also finished ${podium.join(' and ')}.` : ' There’s room on the shelf for another.';
        return { title: d.titles.length === 1 ? `Champion, ${d.titles[0]}.` : `${d.titles.length} titles.`, body: `${listYears(d.titles)}. ${since}${also}`, note: 'The shelf' };
      }
      if (podium.length) {
        const title = d.runner_ups.length > 1 ? `${d.runner_ups.length} finals, no ring.` : d.runner_ups.length ? 'One game short.' : 'Close, not quite.';
        return { title, body: `${plural(d.past_seasons.length, 'season')}, ${plural(d.playoff_seasons.length, 'playoff trip')}, no titles yet. You finished ${podium.join(' and ')}.`, note: 'So close' };
      }
      const best = d.best_finish ? ` Best finish: ${ordinal(d.best_finish)}.` : '';
      return { title: 'Still chasing the first one.', body: `${plural(d.past_seasons.length, 'season')}, ${plural(d.playoff_seasons.length, 'playoff trip')}, no hardware yet.${best} The shelf is waiting.`, note: 'Reserved' };
    }
    case 'mirror': {
      const t = d.then, n = d.now, c = d.win_change;
      const lastYear = t.is_champion ? 'won it all' : t.is_runner_up ? 'made the final' : t.made_playoffs ? 'made the playoffs' : t.final_rank ? `finished ${ordinal(t.final_rank)}` : `went ${dash(t.record)}`;
      if (c <= -3) return { title: `${dash(t.record)} to ${dash(n.record)}.`, body: `Last year ${t.team_name} ${lastYear}. This year: ${plural(Math.abs(c), 'fewer win')}. Mirror, mirror, what happened?`, note: 'Cracked' };
      if (c >= 3) return { title: `${dash(t.record)} to ${dash(n.record)}.`, body: `Last year ${t.team_name} ${lastYear}. This year: ${plural(c, 'more win')}. Whatever you did over the summer, it worked.`, note: 'Glow-up' };
      return { title: 'Same as last year.', body: `${dash(t.record)} then, ${dash(n.record)} now. Last year you ${lastYear}.`, note: 'Familiar' };
    }
    case 'rival': {
      const them = firstName(d.name);
      const a = d.all_time;
      const year = d.this_year.length ? ` This year: ${d.this_year.map((g) => `${g.result === 'W' ? 'won' : g.result === 'L' ? 'lost' : 'tied'} in Week ${g.week}`).join(', ')}.` : ' You didn’t meet this year.';
      return { title: `You vs. ${them}.`, body: `All-time: ${dash(a.record)} in ${plural(a.meetings, 'meeting')}.${year}`, note: 'The rivalry' };
    }
    case 'badges':
      return { title: d.badges.length === 1 ? 'You led the league in one thing.' : `You led the league in ${d.badges.length} things.`, body: 'Not all of them are compliments.', note: 'Hardware' };
    case 'archetype': {
      const a = ARCHETYPES[d.key] || ARCHETYPES.grinder;
      return { title: a.label, body: a.blurb, note: `${me}’s season, in one card` };
    }
    case 'share':
      return { title: `That was ${me}’s 2026.`, body: 'Save the card and drop it in the group chat.', note: 'Thanks for watching' };
    case 'letter':
      return { title: 'A note from the commissioner', body: '', note: '' };
    default:
      return { title: '', body: '', note: '' };
  }
}
