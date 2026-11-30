import { useEffect, useState } from "react";
import type { Picks, ScenarioRow } from "../../lib/playoffScenario";
import { scenarioOdds, type RaceModel } from "./useRaceModel";

export interface Conditional { home: Map<string, ScenarioRow>; away: Map<string, ScenarioRow> }

/**
 * Odds with one game's result forced each way, on top of `picks`, computed
 * a game at a time between frames so the page never locks up. Same
 * simulator, same seed and the same rules as the baseline, so differences
 * are the effect of the forced result, not noise.
 */
export function useConditionalOdds(model: RaceModel, gameIds: string[], picks: Picks): { results: Map<string, Conditional>; done: boolean } {
  const key = JSON.stringify([gameIds, picks]);
  const [state, setState] = useState<{ key: string; results: Map<string, Conditional> }>({ key: "", results: new Map() });
  useEffect(() => {
    let cancelled = false, i = 0;
    const results = new Map<string, Conditional>();
    setState({ key, results: new Map() });
    const step = () => {
      if (cancelled || i >= gameIds.length) return;
      const id = gameIds[i++];
      const toMap = (rows: ScenarioRow[] | null) => new Map((rows ?? []).map(r => [r.ownerId, r]));
      results.set(id, { home: toMap(scenarioOdds(model, { ...picks, [id]: "HOME" })), away: toMap(scenarioOdds(model, { ...picks, [id]: "AWAY" })) });
      setState({ key, results: new Map(results) });
      timer = window.setTimeout(step, 0);
    };
    let timer = window.setTimeout(step, 30);
    return () => { cancelled = true; window.clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [model, key]);
  const fresh = state.key === key;
  return { results: fresh ? state.results : new Map(), done: fresh && state.results.size >= gameIds.length };
}
