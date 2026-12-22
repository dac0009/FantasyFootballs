"""Matchup to watch: in the playoffs it features the title bracket."""

from pipeline import gotw
from pipeline.constants import GAME_CONSOLATION, GAME_PLAYOFF, GAME_REGULAR


def game(mid, week, home, away, game_type, completed=False):
    return {
        "matchup_id": mid, "season": 2026, "week": week, "completed": completed, "is_bye": False,
        "home_owner_id": home, "away_owner_id": away,
        "home_team_name": home.upper(), "away_team_name": away.upper(), "game_type": game_type,
    }


STANDINGS = [
    {"owner_id": o, "points_for": pf, "games": 14, "avg_score": pf / 14, "score_stdev": 20.0,
     "wins": w, "losses": 14 - w, "record": f"{w}-{14 - w}", "win_pct": w / 14}
    for o, pf, w in [("a", 2000, 12), ("b", 1900, 10), ("c", 1950, 9), ("d", 1990, 9), ("e", 1700, 8), ("f", 1880, 8)]
]
ALL_PLAY = {s["owner_id"]: {"wins": s["wins"] * 10, "losses": 154 - s["wins"] * 10, "win_pct": s["wins"] / 14} for s in STANDINGS}


def pick(matchups):
    return gotw.select_game_of_the_week(
        matchups, [], STANDINGS, ALL_PLAY, {}, 2026,
        playoff_team_count=6, regular_season_weeks=14, playoff_picture=None,
    )


def test_semifinal_beats_a_consolation_game():
    week16 = [
        game("5th", 16, "c", "d", GAME_CONSOLATION),  # the two best scorers, but only for 5th place
        game("semi1", 16, "a", "e", GAME_PLAYOFF),
        game("semi2", 16, "b", "f", GAME_PLAYOFF),
    ]
    result = pick([game("r1", 15, "c", "f", GAME_PLAYOFF, completed=True), *week16])
    assert result["week"] == 16
    assert result["pick"]["matchup_id"] in {"semi1", "semi2"}
    assert {r["matchup_id"] for r in result["ranked"]} == {"semi1", "semi2"}
    assert result["pick"]["stage"] == "Semifinal"
    assert result["pick"]["reasons"][0].startswith("a semifinal")


def test_stage_names():
    assert gotw.playoff_stage({"game_type": GAME_PLAYOFF, "week": 17}, 17) == "Championship"
    assert gotw.playoff_stage({"game_type": GAME_PLAYOFF, "week": 16}, 17) == "Semifinal"
    assert gotw.playoff_stage({"game_type": GAME_PLAYOFF, "week": 15}, 17) == "Round 1"
    assert gotw.playoff_stage({"game_type": GAME_CONSOLATION, "week": 17}, 17) is None
    assert gotw.playoff_stage({"game_type": GAME_PLAYOFF, "week": 17}, None) is None


def test_regular_season_is_unchanged():
    result = pick([game("x", 9, "a", "b", GAME_REGULAR), game("y", 9, "c", "d", GAME_REGULAR)])
    assert len(result["ranked"]) == 2
    assert all(r["stage"] is None for r in result["ranked"])
