/**
 * The jokes live here and only here. Every function takes facts that were
 * computed elsewhere and returns a line of commentary; none of them computes
 * a statistic or makes a factual claim the caller didn't hand it.
 */
import type { EventKind } from "./raceEngine";

/** Team names straight from ESPN carry stray bullets and double spaces. */
export function cleanName(name: string | null | undefined, fallback = "Unknown team"): string {
  return (name ?? fallback).replace(/^[\s•·*]+/, "").replace(/\s{2,}/g, " ").trim() || fallback;
}

/** Ticker symbols for the Stock Exchange and track flags. */
const TAGS: Record<string, string> = {
  "abhik-patel": "CRSH", "tyler-kuiken": "MOMS", "russell-cameron": "JD5", "dylan-williams": "4FR4",
  "jack-johnson": "LUCH", "jakob-frank": "MOTH", "preston-hill": "CHEF", "mikey-fidler": "CRUZ",
  "dylan-turner": "MMW", "dominick-cifelli": "KIRK", "justin-ripple": "PNDA", "dom-campese": "BSB",
};
export function tagFor(ownerId: string, teamName: string): string {
  if (TAGS[ownerId]) return TAGS[ownerId];
  const letters = cleanName(teamName).replace(/[^A-Za-z0-9 ]/g, "").split(" ").filter(Boolean);
  return (letters.length > 1 ? letters.map(w => w[0]).join("") : letters[0] ?? "????").slice(0, 4).toUpperCase();
}

const pick = <T,>(list: T[], key: string): T => {
  let h = 0; for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return list[h % list.length];
};

/** Pit chief's one-liner, chosen by situation. */
export function pitQuip(s: {
  ownerId: string; status: "clinched" | "eliminated" | "alive"; odds: number | null; seed: number;
  luck: number | null; allPlayPct: number | null; winPct: number; pfRank: number; streak: string | null;
}): string {
  const k = s.ownerId;
  if (s.status === "eliminated") return pick([
    "Engine's out, tyres are gone, and the driver is already talking about next year's draft.",
    "We've stopped calling this a pit stop. It's a parking space.",
    "The tow truck has been booked. The tow truck driver is better at fantasy football.",
  ], k);
  if (s.status === "clinched") return pick([
    "Car's in the paddock. Crew's arguing about seeding, which is a nice problem to have.",
    "Ticket punched. Now the only job is not embarrassing anyone in the first round.",
  ], k);
  if (s.luck != null && s.luck >= 2) return pick([
    "Pit chief has asked us to stop asking how this car is still on the road.",
    "The schedule has been carrying this team like a mother carries a toddler through a Costco.",
  ], k);
  if (s.luck != null && s.luck <= -2) return pick([
    "Fast car, cursed calendar. Every week they draw the guy who just found 180 points.",
    "Crew chief has filed a formal complaint with the scheduling department. There is no scheduling department.",
  ], k);
  if (s.odds != null && s.odds < 0.1) return pick([
    "Mathematically alive in the way a raccoon in a dumpster is technically 'dining out'.",
    "Needs a miracle, a calculator and at least two rivals to forget to set lineups.",
  ], k);
  if (s.streak && /^L[3-9]/.test(s.streak)) return "The engine light has been on since October. Nobody knows what it means.";
  if (s.streak && /^W[3-9]/.test(s.streak)) return "Running hot. Somebody check the fuel for performance enhancers.";
  if (s.pfRank <= 3) return "Points machine. The only question is whether the brakes work in December.";
  if (s.seed >= 5 && s.seed <= 8) return "Sitting right on the bubble, which is the worst place to sit, ask anyone who's been on one.";
  return pick([
    "Running steady. Not pretty, not broken, which in this league counts as elite.",
    "Middle of the pack, mostly on purpose.",
  ], k);
}

/** Broadcast caller for a race event. Returns a short prefix; the fact follows it. */
export function eventCall(kind: EventKind, key: string): string {
  const calls: Record<EventKind, string[]> = {
    "season-high": ["NEW TRACK RECORD!", "STOPWATCH BROKEN!"],
    "week-high": ["FASTEST LAP.", "Quickest car on the course."],
    "blowout": ["TOTAL DEMOLITION.", "Somebody call a tow truck."],
    "nail-biter": ["PHOTO FINISH!", "By a bumper!"],
    "upset": ["UPSET ON THE BACK STRETCH!", "Nobody had this on the board."],
    "bad-beat": ["ROBBED.", "Fast car, wrong opponent."],
    "lucky-win": ["STOLEN!", "Crawled across the line and still got the trophy."],
    "new-leader": ["NEW LEADER!", "Change at the front!"],
    "into-playoffs": ["INTO THE PLAYOFF PLACES!", "Through the gate!"],
    "out-of-playoffs": ["SPUN OUT OF THE TOP SIX!", "Dropped below the line!"],
    "clinched": ["CHECKERED FLAG!", "Punched the ticket!"],
    "eliminated": ["TO THE JUNKYARD.", "Wheels off. Season over."],
    "bye-clinched": ["FEET UP FOR WEEK 15!", "Bye week secured!"],
  };
  return pick(calls[kind], key);
}

export const JUNK_CAPTIONS = [
  "Hanging from the Elimination Oak",
  "Nose-down in Bubble Ditch",
  "On the hook, heading for the crusher",
  "Top of the scrap pile",
  "Rusting quietly behind the fence",
  "Up on blocks",
];
