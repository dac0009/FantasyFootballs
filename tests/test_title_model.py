"""The title-game pick."""

import random

from pipeline import title_model

OWNERS = ["a", "b", "c", "d"]
STRENGTH = {"a": 140, "b": 125, "c": 115, "d": 100}


def _league(seasons=(2022, 2023, 2024, 2025, 2026), weeks=16, seed=3):
    """Four teams of known strength playing round-robin, plus a 2026 final: a vs b."""
    rng = random.Random(seed)
    team_weeks, rosters = [], []
    for season in seasons:
        for week in range(1, weeks + 1):
            order = OWNERS[:1] + rng.sample(OWNERS[1:], 3)
            score = {o: STRENGTH[o] + rng.gauss(0, 20) for o in OWNERS}
            for x, y in (order[:2], order[2:]):
                for me, them in ((x, y), (y, x)):
                    team_weeks.append({
                        "season": season, "week": week, "matchup_id": f"{season}-{week}-{min(x, y)}",
                        "owner_id": me, "opponent_owner_id": them,
                        "score": score[me], "opponent_score": score[them],
                    })
                    rosters.append({"season": season, "week": week, "owner_id": me, "started": True,
                                    "projected": STRENGTH[me] + rng.gauss(0, 8)})
    final = {"season": 2026, "week": 17, "stage": "Championship", "matchup_id": "2026-17-f",
             "home_owner_id": "b", "away_owner_id": "a"}
    return [final], team_weeks, rosters


def _predict(matchups, team_weeks, rosters):
    return title_model.build_prediction(2026, matchups=matchups, team_weeks=team_weeks, rosters=rosters)


def test_better_team_is_favored_and_chances_add_up():
    pick = _predict(*_league())
    chance = {t["owner_id"]: t["win_prob"] for t in pick["teams"]}
    assert pick["favorite_owner_id"] == "a"
    assert 0.5 < chance["a"] < 0.95
    assert abs(sum(chance.values()) - 1) < 0.0011
    assert pick["margin"] > 0
    assert pick["backtest"]["accuracy"] > 0.6


def test_order_of_the_teams_does_not_matter():
    matchups, team_weeks, rosters = _league()
    flipped = [{**matchups[0], "home_owner_id": "a", "away_owner_id": "b"}]
    first = {t["owner_id"]: t["win_prob"] for t in _predict(matchups, team_weeks, rosters)["teams"]}
    assert first == {t["owner_id"]: t["win_prob"] for t in _predict(flipped, team_weeks, rosters)["teams"]}


def test_nothing_from_the_title_week_changes_the_pick():
    matchups, team_weeks, rosters = _league()
    before = _predict(matchups, team_weeks, rosters)
    for me, them, mine, theirs in (("a", "b", 60.0, 200.0), ("b", "a", 200.0, 60.0)):
        team_weeks.append({"season": 2026, "week": 17, "matchup_id": "2026-17-f", "owner_id": me,
                           "opponent_owner_id": them, "score": mine, "opponent_score": theirs})
        rosters.append({"season": 2026, "week": 17, "owner_id": me, "started": True, "projected": 10.0})
    assert _predict(matchups, team_weeks, rosters) == before


def test_no_pick_without_finalists_or_history():
    matchups, team_weeks, rosters = _league()
    assert _predict([], team_weeks, rosters) is None
    assert _predict([{**matchups[0], "stage": "Semifinal"}], team_weeks, rosters) is None
    short = [r for r in team_weeks if r["season"] == 2026]
    assert _predict(matchups, short, rosters) is None
    assert _predict(matchups, team_weeks, []) is None
