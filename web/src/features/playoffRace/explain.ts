import type { Enumeration } from "./raceEngine";

export interface PathExplanation { headline: string; lines: string[]; bye: string | null }

type NameOf = (id: string) => string;

/**
 * Turn the exact enumeration into plain sentences for one team. Every
 * sentence is a certainty ("a loss eliminates them"), never a likelihood.
 */
export function explainPath(ownerId: string, e: Enumeration, name: NameOf, opts: { byesExist: boolean; divisionByes: boolean }): PathExplanation {
  const v = e.verdicts[ownerId];
  const lines: string[] = [];
  let bye: string | null = null;
  if (!v) return { headline: "No data for this team.", lines, bye };
  const outcomes = e.outcomes ? `${e.outcomes.toLocaleString("en-US")} possible combinations` : "every combination";

  if (opts.byesExist) {
    const how = opts.divisionByes ? "a first-round bye (division title)" : "a first-round bye";
    bye = v.bye === "clinched" ? `Clinched ${how}.` : v.bye === "eliminated" ? `Can no longer earn ${how}.` : `Still alive for ${how}.`;
  }

  if (e.method === "final") {
    return { headline: v.playoff === "clinched" ? "In the playoffs. The regular season is over." : "Out. The regular season is over.", lines, bye };
  }
  if (v.playoff === "clinched")
    return { headline: e.method === "exact" ? `Clinched. Checked all ${outcomes} of the remaining results and they're in every time, even losing every tiebreak.` : "Clinched: nobody below them can catch them, even if they lose out.", lines, bye };
  if (v.playoff === "eliminated")
    return { headline: e.method === "exact" ? `Eliminated. Checked all ${outcomes} of the remaining results and none gets them in, even winning every tiebreak.` : "Eliminated: even winning out, too many teams already have more wins.", lines, bye };

  if (e.method !== "exact" || !e.paths) {
    return { headline: "Still alive as far as this page will say. Exact clinch and elimination math isn't available for this data (too many games left, or the seeding rules couldn't be confirmed against ESPN).", lines, bye };
  }
  const path = e.paths[ownerId];
  const own = path.filter(g => g.home === ownerId || g.away === ownerId);
  const others = path.filter(g => g.home !== ownerId && g.away !== ownerId);
  const sideOf = (g: (typeof path)[number]) => (g.home === ownerId ? 0 : 1);
  const opp = (g: (typeof path)[number]) => name(g.home === ownerId ? g.away : g.home);

  const mustWin = own.filter(g => !g.possible[1 - sideOf(g)]);
  const clinchers = own.filter(g => g.guaranteed[sideOf(g)]);
  if (own.length && mustWin.length === own.length) lines.push(`Must win out: a loss in any of their ${own.length} remaining game${own.length > 1 ? "s" : ""} ends it.`);
  else for (const g of mustWin) lines.push(`Must beat ${opp(g)} in Week ${g.week}. A loss there eliminates them.`);
  for (const g of clinchers) lines.push(`Beating ${opp(g)} in Week ${g.week} clinches a spot, whatever else happens.`);
  for (const g of others) {
    for (const r of [0, 1] as const) {
      const winner = name(r === 0 ? g.home : g.away), loser = name(r === 0 ? g.away : g.home);
      if (!g.possible[1 - r]) lines.push(`Needs ${winner} to beat ${loser} in Week ${g.week}. The other result eliminates them.`);
      if (g.guaranteed[r]) lines.push(`Clinches if ${winner} beats ${loser} in Week ${g.week}.`);
    }
  }
  const headline = lines.length ? "Still alive. What is certain:" :
    "Still alive. No single result clinches or eliminates them on its own yet, so it comes down to combinations.";
  return { headline, lines, bye };
}
