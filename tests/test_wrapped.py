"""FFBFFL Wrapped: the year-in-review payload."""

import json

import pytest
from conftest import tw

from pipeline import build, cli, wrapped
from pipeline.config import Credentials, LeagueConfig
from pipeline.sample import SampleClient


@pytest.fixture(scope="module")
def assembled():
    league = LeagueConfig(league_id=1, first_season=2019, last_season=2026,
                          team_count_hint=12, name="Test")
    dataset = build.collect(
        league, Credentials(swid="{x}", espn_s2="y"), seasons=list(range(2019, 2027)),
        use_cache=False, client=SampleClient(1),
    )
    return build.assemble(dataset)


def _wrap(assembled, season, *, team_weeks=None):
    meta = assembled["season_data"][season]["meta"]
    return wrapped.build_wrapped(
        season,
        team_weeks=team_weeks if team_weeks is not None else assembled["team_weeks"],
        roster_rows=assembled["rosters"],
        draft_picks=assembled["drafts"].get(season) or [],
        drafts_by_season=assembled["drafts"],
        players=assembled["players"],
        owner_payloads=assembled["owner_payloads"],
        standings=assembled["standings_by_season"][season],
        slot_counts=meta.get("lineup_slot_counts") or {},
        regular_season_weeks=meta.get("regular_season_weeks"),
        playoff_team_count=meta.get("playoff_team_count"),
    )


@pytest.fixture(scope="module")
def wrap2025(assembled):
    payload = _wrap(assembled, 2025)
    assert payload is not None
    return payload


class TestWhenItIsBuilt:
    def test_not_built_mid_season(self, assembled):
        # The sample league's 2026 is still in progress.
        assert assembled["wrapped"] is None

    def test_not_built_when_a_regular_week_is_missing(self, assembled):
        rows = [r for r in assembled["team_weeks"] if not (r["season"] == 2025 and r["week"] == 14)]
        assert _wrap(assembled, 2025, team_weeks=rows) is None

    def test_not_built_without_lineups(self, assembled):
        meta = assembled["season_data"][2025]["meta"]
        payload = wrapped.build_wrapped(
            2025, team_weeks=assembled["team_weeks"], roster_rows=[], draft_picks=[], drafts_by_season={},
            players=assembled["players"], owner_payloads=assembled["owner_payloads"],
            standings=assembled["standings_by_season"][2025], slot_counts=meta["lineup_slot_counts"],
            regular_season_weeks=14, playoff_team_count=6,
        )
        assert payload is None

    def test_a_half_finished_week_is_not_final(self):
        rows = [tw(2026, w, t, 100, t + 1, 90) for w in (1, 2) for t in (1, 3)]
        assert wrapped.is_regular_season_final(rows, 2)
        assert not wrapped.is_regular_season_final(rows[:-1], 2)

    def test_playoff_games_do_not_change_it(self, assembled, wrap2025):
        regular_only = [
            r for r in assembled["team_weeks"]
            if not (r["season"] == 2025 and r["game_type"] != "regular")
        ]
        assert _wrap(assembled, 2025, team_weeks=regular_only) == wrap2025


class TestOwnerWraps:
    def test_one_wrap_per_team(self, assembled, wrap2025):
        teams = {s["owner_id"] for s in assembled["standings_by_season"][2025]}
        assert set(wrap2025["owners"]) == teams
        assert sorted(wrap2025["order"]) == sorted(teams)

    def test_scene_lists_follow_the_rules(self, wrap2025):
        for owner_id, entry in wrap2025["owners"].items():
            scenes = entry["scenes"]
            assert scenes[:2] == ["letter", "opener"], owner_id
            assert scenes[-2:] == ["archetype", "share"], owner_id
            # the trophy shelf is added on top of the cap, never in place of a scene
            assert len(scenes) == len(set(scenes)) <= wrapped.MAX_SCENES + 1
            for core in wrapped.CORE_SCENES:
                assert core in scenes, (owner_id, core)
            assert set(entry["data"]) == set(scenes), owner_id
            if entry["headline"]:
                assert scenes[2] == entry["headline"]

    def test_everyone_with_a_past_gets_the_trophy_shelf(self, assembled, wrap2025):
        for owner_id, entry in wrap2025["owners"].items():
            past = [d for d in assembled["owner_payloads"][owner_id]["seasons_detail"] if d["season"] < 2025]
            assert ("trophies" in entry["scenes"]) == bool(past), owner_id
            if past:
                shelf = entry["data"]["trophies"]
                assert shelf["titles"] == [d["season"] for d in past if d.get("is_champion")]
                assert shelf["runner_ups"] == [d["season"] for d in past if d.get("is_runner_up")]
                assert shelf["thirds"] == [d["season"] for d in past if d.get("final_rank") == 3]
                assert not set(shelf["thirds"]) & set(shelf["titles"] + shelf["runner_ups"])

    def test_headlines_are_spread_out(self, wrap2025):
        heads = [e["headline"] for e in wrap2025["owners"].values() if e["headline"]]
        for scene in set(heads):
            assert heads.count(scene) <= wrapped.HEADLINE_REPEAT

    def test_themes_are_unique(self, wrap2025):
        themes = [e["theme"] for e in wrap2025["owners"].values()]
        assert len(themes) == len(set(themes))

    def test_every_owner_has_their_own_card(self, wrap2025):
        keys = [e["archetype"]["key"] for e in wrap2025["owners"].values()]
        assert len(keys) == len(set(keys))
        assert set(keys) <= set(wrapped.ARCHETYPE_KEYS)

    def test_opener_matches_standings(self, assembled, wrap2025):
        for row in assembled["standings_by_season"][2025]:
            opener = wrap2025["owners"][row["owner_id"]]["data"]["opener"]
            assert opener["record"] == row["record"]
            assert opener["points_for"] == pytest.approx(row["points_for"], abs=0.05)

    def test_rollercoaster_has_every_regular_week(self, wrap2025):
        for entry in wrap2025["owners"].values():
            weeks = [g["week"] for g in entry["data"]["rollercoaster"]["weeks"]]
            assert weeks == list(range(1, 15))

    def test_mvp_points_never_exceed_team_points(self, wrap2025):
        for entry in wrap2025["owners"].values():
            mvp = entry["data"]["mvp"]["mvp"]
            assert 0 < mvp["share"] <= 1
            assert mvp["points"] <= entry["data"]["opener"]["points_for"] + 0.1

    def test_payload_is_strict_json(self, wrap2025):
        json.dumps(wrap2025, allow_nan=False)


class TestLeagueWrap:
    def test_league_highlights_are_consistent(self, assembled, wrap2025):
        league = wrap2025["league"]
        scores = [r["score"] for r in assembled["team_weeks"]
                  if r["season"] == 2025 and r["game_type"] == "regular"]
        assert league["highest"]["score"] == pytest.approx(max(scores))
        assert league["lowest"]["score"] == pytest.approx(min(scores))
        assert league["totals"]["points"] == pytest.approx(sum(scores), abs=0.1)
        assert league["blowout"]["margin"] >= league["closest"]["margin"]
        assert league["luckiest"]["schedule_luck"] >= league["unluckiest"]["schedule_luck"]

    def test_standings_follow_playoff_seeds(self, assembled, wrap2025):
        seeds = [row["seed"] for row in wrap2025["league"]["standings"]]
        assert seeds == sorted(seeds)
        assert wrap2025["order"] == [row["owner_id"] for row in wrap2025["league"]["standings"]]

    def test_player_cards_keep_player_names(self, wrap2025):
        league = wrap2025["league"]
        owner_names = {e["name"] for e in wrap2025["owners"].values()}
        for key in ("top_player", "steal", "bust"):
            if league[key]:
                assert league[key]["name"] not in owner_names
                assert league[key]["owner"]["name"] in owner_names


class TestPieces:
    def test_streaks(self):
        assert wrapped._streaks(list("WWLWWWLLT")) == (3, 2)
        assert wrapped._streaks([]) == (0, 0)

    def test_team_names_are_cleaned(self):
        assert wrapped.clean_team_name("Bring Back The  4 for 4") == "Bring Back The 4 for 4"
        assert wrapped.clean_team_name("• Mothman for MVP") == "Mothman for MVP"
        assert wrapped.clean_team_name(". Fuck Trae Young") == "Fuck Trae Young"

    def test_bench_regret_and_painful_sit(self):
        players = {1: {"name": "Starter RB", "position": "RB"}, 2: {"name": "Bench RB", "position": "RB"},
                   3: {"name": "QB", "position": "QB"}}
        rows = [
            {"season": 2026, "week": 1, "player_id": 1, "lineup_slot_id": 2, "started": True, "points": 3.0},
            {"season": 2026, "week": 1, "player_id": 2, "lineup_slot_id": 20, "started": False, "points": 25.0},
            {"season": 2026, "week": 1, "player_id": 3, "lineup_slot_id": 0, "started": True, "points": 20.0},
        ]
        game = tw(2026, 1, 1, 23.0, 2, 30.0)
        out = wrapped.lineup_analysis(rows, players, {0: 1, 2: 1}, {1: game})
        assert out["bench_regret"] == pytest.approx(22.0)
        sit = out["painful_sit"]
        assert sit["benched"]["name"] == "Bench RB" and sit["started"]["name"] == "Starter RB"
        assert sit["cost"] == pytest.approx(22.0)
        assert sit["would_have_flipped"] is True
        assert [g["week"] for g in out["lineup_losses"]] == [1]
        assert out["mvp"]["name"] == "QB"

    def test_steal_and_bust(self):
        picks = [
            {"round": 1, "overall_pick": 1, "value": -40, "value_rank": 41, "season_points": 50.0},
            {"round": 2, "overall_pick": 20, "value": 5, "value_rank": 15, "season_points": 150.0},
            {"round": 10, "overall_pick": 110, "value": 90, "value_rank": 20, "season_points": 250.0},
            {"round": 14, "overall_pick": 170, "value": 49, "value_rank": 121, "season_points": 60.0},
        ]
        steal, bust = wrapped._steal_and_bust(picks)
        assert steal["overall_pick"] == 110
        assert bust["overall_pick"] == 1

    def test_a_steal_has_to_score_like_a_starter(self):
        picks = [{"round": 14, "overall_pick": 170, "value": 49, "value_rank": 121, "season_points": 60.0}]
        assert wrapped._steal_and_bust(picks) == (None, None)


class TestPublishing:
    def test_publish_writes_wrapped_and_prunes_stale_owner_files(self, assembled, tmp_path):
        stale = tmp_path / "owners" / "someone-who-left.json"
        stale.parent.mkdir(parents=True)
        stale.write_text("{}")
        payload = dict(assembled)
        payload["wrapped"] = {"season": 2026, "owners": {}}
        result = build.publish(payload, tmp_path, allow_shrink=True)
        assert not stale.exists()
        assert "wrapped/2026.json" in result["files"]
        written = {p.name for p in (tmp_path / "owners").glob("*.json")}
        assert written == {f"{o}.json" for o in assembled["owner_payloads"]}

    def test_a_wrapped_bug_never_blocks_a_refresh(self, assembled, monkeypatch):
        def boom(_):
            raise RuntimeError("bad scene")
        monkeypatch.setattr(wrapped, "from_assembled", boom)
        payload = {**assembled, "limitations": []}
        assert build._build_wrapped(payload) is None
        assert payload["limitations"]

    def test_sample_refuses_to_overwrite_real_data(self, tmp_path, monkeypatch, capsys):
        (tmp_path / "meta.json").write_text(json.dumps({"source": "espn"}))
        monkeypatch.setattr(cli, "DATA_DIR", tmp_path)
        assert cli.main(["sample"]) == 1
        assert "--data-dir" in capsys.readouterr().err
        assert json.loads((tmp_path / "meta.json").read_text())["source"] == "espn"
