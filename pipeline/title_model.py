"""Who wins the title game: a small model, checked against the league's history.

The model
---------
Two things are known about each finalist before the game:

* **Season scoring**: its scoring average so far, minus the league average,
  pulled toward zero as if it had played four more average games.
* **Lineup strength**: what ESPN projected for the lineup it started in its
  most recent week. (ESPN does not give the pipeline a week's projections
  until that week is on the books, so this is always one week old.)

The predicted margin is a weighted sum of the two teams' differences in those
numbers. The weights, and how far real margins stray from the prediction, are
fitted by least squares on every league game from Week 7 on, always using only
what was known before that game. The win probability is the normal chance that
the margin lands on each side of zero.

How good it is
--------------
``backtest`` reports how often the favorite won when each season was predicted
by a model fitted on the *other* seasons. One fantasy game is mostly noise, so
expect about 60%. Recent form, a season-average version and a
player-by-player version were tried too and did not predict better.

Nothing from the title week is used, so the pick does not move while the
game is being played or after it ends.
"""

from __future__ import annotations

import json
import math
from collections import defaultdict
from collections.abc import Iterable, Sequence
from pathlib import Path

from .metrics import r2, r3
from .playoffs import SHRINKAGE_GAMES

#: First week used for fitting: earlier averages are too thin.
FIRST_WEEK = 7
MIN_GAMES = 5
#: Below this many past games the weights would be guesses, so make no pick.
MIN_TRAINING_GAMES = 60


def _normal_cdf(x: float) -> float:
    return 0.5 * (1.0 + math.erf(x / math.sqrt(2.0)))


class _Known:
    """What was known about each team before a given week."""

    def __init__(self, team_weeks: Iterable[dict], rosters: Iterable[dict]):
        self.scores: dict[int, dict[str, dict[int, float]]] = defaultdict(lambda: defaultdict(dict))
        for row in team_weeks:
            if row.get("score"):
                self.scores[row["season"]][row["owner_id"]][row["week"]] = row["score"]
        self.lineups: dict[tuple[int, str], dict[int, float]] = defaultdict(lambda: defaultdict(float))
        for row in rosters:
            if row.get("started") and row.get("owner_id"):
                self.lineups[row["season"], row["owner_id"]][row["week"]] += row.get("projected") or 0.0

    def team(self, season: int, owner: str, week: int) -> dict | None:
        mine = [s for w, s in self.scores[season][owner].items() if w < week]
        weeks = [w for w, total in self.lineups[season, owner].items() if w < week and total > 0]
        if len(mine) < MIN_GAMES or not weeks:
            return None
        league = [s for team in self.scores[season].values() for w, s in team.items() if w < week]
        league_avg = sum(league) / len(league)
        average = sum(mine) / len(mine)
        n = len(mine)
        return {
            "scoring_avg": average,
            "scoring": n * (average - league_avg) / (n + SHRINKAGE_GAMES),
            "lineup_projection": self.lineups[season, owner][max(weeks)],
            "lineup_week": max(weeks),
        }


def _difference(a: dict, b: dict) -> tuple[float, float]:
    return a["scoring"] - b["scoring"], a["lineup_projection"] - b["lineup_projection"]


def _fit(games: Sequence[tuple]) -> tuple[float, float, float] | None:
    """Least-squares weights (no intercept: neither side is 'home') and spread."""
    xx = xy = yy = xm = ym = 0.0
    for (x, y), margin in games:
        xx, xy, yy = xx + x * x, xy + x * y, yy + y * y
        xm, ym = xm + x * margin, ym + y * margin
    det = xx * yy - xy * xy
    if len(games) < MIN_TRAINING_GAMES or det <= 1e-9:
        return None
    w1, w2 = (yy * xm - xy * ym) / det, (xx * ym - xy * xm) / det
    spread = math.sqrt(sum((m - w1 * x - w2 * y) ** 2 for (x, y), m in games) / len(games))
    return (w1, w2, spread) if spread > 0 else None


def title_matchup(matchups: Iterable[dict], season: int) -> dict | None:
    for game in matchups:
        if (game["season"] == season and game.get("stage") == "Championship"
                and game.get("home_owner_id") and game.get("away_owner_id")):
            return game
    return None


def build_prediction(season: int, *, matchups: Sequence[dict], team_weeks: Sequence[dict],
                     rosters: Sequence[dict]) -> dict | None:
    """The pick for this season's title game, or None until both finalists are known."""
    game = title_matchup(matchups, season)
    if game is None:
        return None
    week = game["week"]
    known = _Known(team_weeks, rosters)
    owners = [game["home_owner_id"], game["away_owner_id"]]
    sides = [known.team(season, owner, week) for owner in owners]
    if None in sides:
        return None

    history = []  # (season, differences, margin)
    seen = set()
    for row in team_weeks:
        past = row["season"] < season or (row["season"] == season and row["week"] < week)
        if (not past or row["week"] < FIRST_WEEK or row["matchup_id"] in seen
                or not row.get("opponent_owner_id") or not row.get("score")
                or row["score"] == row["opponent_score"]):
            continue
        seen.add(row["matchup_id"])
        a = known.team(row["season"], row["owner_id"], row["week"])
        b = known.team(row["season"], row["opponent_owner_id"], row["week"])
        if a and b:
            history.append((row["season"], _difference(a, b), row["score"] - row["opponent_score"]))

    fit = _fit([(x, m) for _, x, m in history])
    if fit is None:
        return None

    right = tested = 0
    for held_out in sorted({s for s, _, _ in history}):
        other = _fit([(x, m) for s, x, m in history if s != held_out])
        if other is None:
            continue
        for s, (x, y), margin in history:
            if s == held_out:
                tested += 1
                right += (other[0] * x + other[1] * y > 0) == (margin > 0)

    x, y = _difference(*sides)
    margin = fit[0] * x + fit[1] * y
    chance = _normal_cdf(margin / fit[2])
    return {
        "season": season,
        "week": week,
        "matchup_id": game["matchup_id"],
        "favorite_owner_id": owners[0] if margin >= 0 else owners[1],
        "margin": r2(abs(margin)),
        "teams": [
            {
                "owner_id": owner,
                "win_prob": r3(p),
                "scoring_avg": r2(side["scoring_avg"]),
                "lineup_projection": r2(side["lineup_projection"]),
                "lineup_week": side["lineup_week"],
            }
            for owner, side, p in zip(owners, sides, (chance, 1 - chance), strict=True)
        ],
        "model": {"scoring_weight": r3(fit[0]), "lineup_weight": r3(fit[1]), "margin_sd": r2(fit[2])},
        "backtest": {"games": tested, "correct": right, "accuracy": r3(right / tested) if tested else None},
    }


def from_assembled(assembled: dict) -> dict | None:
    return build_prediction(
        assembled["current_season"], matchups=assembled["matchups"],
        team_weeks=assembled["team_weeks"], rosters=assembled["rosters"],
    )


def from_data_dir(data_dir: Path) -> dict | None:
    """Rebuild the pick from already-published data/ (no ESPN needed)."""
    def read(rel):
        return json.loads((data_dir / rel).read_text(encoding="utf-8"))

    meta = read("meta.json")
    rosters = [row for s in meta["seasons"] if (data_dir / f"rosters/{s}.json").exists()
               for row in read(f"rosters/{s}.json")]
    return build_prediction(
        meta["current_season"], matchups=read("matchups.json"),
        team_weeks=read("team_weeks.json"), rosters=rosters,
    )
