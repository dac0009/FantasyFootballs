"""FFBFFL Wrapped: a year-in-review for the league and for every owner.

Everything here is computed from data the pipeline already has (team weeks,
weekly lineups, drafts, careers). The website only animates it.

Scope is the regular season of the current year. A wrap is only built once
every regular-season week is final, so it never shows half a season, and the
playoffs never change it.

Each owner gets a different wrap: every possible scene gets a "notability"
score from that owner's season, the strongest becomes the headline right after
the opener, and the weaker optional ones are left out.
"""

from __future__ import annotations

import json
import logging
import re
from collections import Counter, defaultdict
from collections.abc import Iterable, Sequence
from pathlib import Path
from statistics import median

from .constants import GAME_REGULAR, SLOT_ELIGIBILITY
from .metrics import optimal_lineup

log = logging.getLogger(__name__)

BENCH_SLOT = 20
IR_SLOT = 21
NO_DRAFT_VALUE_POSITIONS = {"K", "D/ST"}
CLOSE_GAME = 10.0
THEME_COUNT = 12
MAX_SCENES = 12
#: How many owners may open with the same headline scene.
HEADLINE_REPEAT = 2

#: Scenes every owner sees, whatever their season was like.
CORE_SCENES = ("letter", "opener", "rollercoaster", "mvp", "archetype", "share")
#: Every manager card, quiet fallbacks last. The site has words and a badge for each.
ARCHETYPE_KEYS = (
    "lucky", "cursed", "juggernaut", "boom_bust", "metronome", "overthinker", "savant",
    "waiver_hawk", "draft_guru", "closer", "heartbreak_kid", "free_fall", "glow_up",
    "treadmill", "first_out", "grinder", "long_winter", "wild_card",
)
#: The story order. The headline is pulled forward to right after the opener.
ARC = (
    "letter",
    "opener",
    "time_machine",
    "name_game",
    "trophies",
    "mirror",
    "rollercoaster",
    "streak",
    "mvp",
    "draft",
    "heartbreak",
    "bench",
    "luck",
    "rival",
    "badges",
    "archetype",
    "share",
)


def r1(value: float | None) -> float | None:
    return None if value is None else round(float(value), 1)


def r2(value: float | None) -> float | None:
    return None if value is None else round(float(value), 2)


def clean_team_name(name: str | None) -> str:
    """Collapse ESPN's doubled spaces and drop decorative leading dots/bullets."""
    text = re.sub(r"\s+", " ", name or "").strip()
    return text.lstrip("•·. -").strip() or text


# ---------------------------------------------------------------------------
# Building blocks
# ---------------------------------------------------------------------------


def season_rows(team_weeks: Iterable[dict], season: int, regular_weeks: int) -> list[dict]:
    return sorted(
        (
            r
            for r in team_weeks
            if r["season"] == season
            and r.get("game_type") == GAME_REGULAR
            and r["week"] <= regular_weeks
            and r.get("score") is not None
        ),
        key=lambda r: (r["week"], r["owner_id"]),
    )


def is_regular_season_final(rows: Sequence[dict], regular_weeks: int | None) -> bool:
    """Every regular-season week is in, and every week has every team's game."""
    if not regular_weeks:
        return False
    per_week = Counter(r["week"] for r in rows)
    if set(per_week) != set(range(1, regular_weeks + 1)):
        return False
    return len(set(per_week.values())) == 1


def _streaks(results: Sequence[str]) -> tuple[int, int]:
    best_w = best_l = run_w = run_l = 0
    for res in results:
        run_w = run_w + 1 if res == "W" else 0
        run_l = run_l + 1 if res == "L" else 0
        best_w, best_l = max(best_w, run_w), max(best_l, run_l)
    return best_w, best_l


def _game(row: dict) -> dict:
    return {
        "week": row["week"],
        "score": r2(row["score"]),
        "opponent_owner_id": row.get("opponent_owner_id"),
        "opponent_team_name": clean_team_name(row.get("opponent_team_name")),
        "opponent_score": r2(row.get("opponent_score")),
        "result": row.get("result"),
        "margin": r2(abs((row["score"] or 0) - (row.get("opponent_score") or 0))),
    }


def _player(players: dict, pid) -> dict:
    p = players.get(pid) or players.get(int(pid)) if pid is not None else None
    p = p or {}
    return {
        "player_id": pid,
        "name": p.get("name") or f"Player {pid}",
        "position": p.get("position") or "",
        "nfl_team": p.get("nfl_team") or "",
    }


def lineup_analysis(
    roster_rows: Sequence[dict],
    players: dict,
    slot_counts: dict[int, int],
    games_by_week: dict[int, dict],
) -> dict | None:
    """Bench regret, MVP and most painful sit for one owner's season."""
    if not roster_rows or not slot_counts:
        return None
    by_week: dict[int, list[dict]] = defaultdict(list)
    for row in roster_rows:
        pos = (players.get(row["player_id"]) or {}).get("position", "UNK")
        by_week[row["week"]].append({**row, "position": pos})

    started_pts: Counter = Counter()
    started_weeks: Counter = Counter()
    best_single: dict | None = None
    regret_total = 0.0
    worst_week: dict | None = None
    painful: dict | None = None
    lineup_losses: list[dict] = []
    weekly_regret: dict[int, float] = {}

    for week in sorted(by_week):
        rows = by_week[week]
        actual = round(sum(r["points"] or 0 for r in rows if r.get("started")), 2)
        best, chosen = optimal_lineup(rows, slot_counts, SLOT_ELIGIBILITY)
        regret = round(max(0.0, best - actual), 2)
        weekly_regret[week] = regret
        regret_total += regret
        game = games_by_week.get(week) or {}
        if worst_week is None or regret > worst_week["regret"]:
            worst_week = {"week": week, "regret": regret, "actual": actual, "optimal": round(best, 2),
                          "result": game.get("result"), "opponent_score": r2(game.get("opponent_score"))}
        if game.get("result") == "L" and best > (game.get("opponent_score") or 0):
            lineup_losses.append({
                "week": week, "actual": actual, "optimal": round(best, 2),
                "opponent_score": r2(game.get("opponent_score")),
                "opponent_team_name": clean_team_name(game.get("opponent_team_name")),
            })
        for r in rows:
            if r.get("started") and r.get("points") is not None:
                started_pts[r["player_id"]] += r["points"]
                started_weeks[r["player_id"]] += 1
                if best_single is None or r["points"] > best_single["points"]:
                    best_single = {"week": week, "points": r2(r["points"]), **_player(players, r["player_id"])}
        chosen_ids = {c["player_id"] for c in chosen}
        starters = [r for r in rows if r.get("started") and r.get("points") is not None]
        for b in rows:
            if b.get("started") or b.get("lineup_slot_id") != BENCH_SLOT or b["player_id"] not in chosen_ids:
                continue
            swaps = [s for s in starters if b["position"] in SLOT_ELIGIBILITY.get(s.get("lineup_slot_id"), set())]
            if not swaps:
                continue
            starter = min(swaps, key=lambda s: s["points"])
            cost = round((b["points"] or 0) - starter["points"], 2)
            if cost <= 0:
                continue
            if painful is None or cost > painful["cost"]:
                margin = abs((game.get("score") or 0) - (game.get("opponent_score") or 0))
                painful = {
                    "week": week,
                    "cost": cost,
                    "benched": {**_player(players, b["player_id"]), "points": r2(b["points"])},
                    "started": {**_player(players, starter["player_id"]), "points": r2(starter["points"])},
                    "result": game.get("result"),
                    "margin": r2(margin),
                    "would_have_flipped": game.get("result") == "L" and cost > margin,
                }

    if not started_pts:
        return None
    team_total = sum(started_pts.values())
    mvp_id, mvp_points = started_pts.most_common(1)[0]
    ride_id = max(started_weeks, key=lambda pid: (started_weeks[pid], started_pts[pid]))
    top5 = [
        {**_player(players, pid), "points": r1(pts), "weeks": started_weeks[pid]}
        for pid, pts in started_pts.most_common(5)
    ]
    return {
        "started_points": r2(team_total),
        "mvp": {**_player(players, mvp_id), "points": r1(mvp_points), "weeks": started_weeks[mvp_id],
                "share": round(mvp_points / team_total, 3) if team_total else None},
        "ride_or_die": {**_player(players, ride_id), "weeks": started_weeks[ride_id], "points": r1(started_pts[ride_id])},
        "best_single_game": best_single,
        "top_players": top5,
        "bench_regret": r2(regret_total),
        "weekly_regret": {str(w): v for w, v in weekly_regret.items()},
        "worst_lineup_week": worst_week,
        "painful_sit": painful,
        "lineup_losses": lineup_losses,
        "started_points_by_player": {str(k): round(v, 2) for k, v in started_pts.items()},
    }


def draft_analysis(picks: Sequence[dict], roster_rows: Sequence[dict], players: dict) -> dict:
    """League-wide draft value: where each pick went vs. where his points ranked."""
    season_points: Counter = Counter()
    for row in roster_rows:
        if row.get("points") is not None:
            season_points[row["player_id"]] += row["points"]
    pool = [
        p for p in picks
        if (players.get(p["player_id"]) or {}).get("position") not in NO_DRAFT_VALUE_POSITIONS
    ]
    ranked = sorted(pool, key=lambda p: (-season_points.get(p["player_id"], 0), p["overall_pick"]))
    value_rank = {p["overall_pick"]: i for i, p in enumerate(ranked, start=1)}
    out: dict[str, list[dict]] = defaultdict(list)
    for p in picks:
        info = _player(players, p["player_id"])
        vr = value_rank.get(p["overall_pick"])
        out[p["owner_id"]].append({
            **info,
            "overall_pick": p["overall_pick"],
            "round": p["round"],
            "round_pick": p.get("round_pick"),
            "season_points": r1(season_points.get(p["player_id"], 0.0)),
            "value_rank": vr,
            "value": (p["overall_pick"] - vr) if vr else None,
        })
    return out


#: A "steal" must have scored like a starter: inside the top this-many drafted players.
STEAL_MAX_VALUE_RANK = 60


def _steal_and_bust(owner_picks: Sequence[dict]) -> tuple[dict | None, dict | None]:
    valued = [p for p in owner_picks if p["value"] is not None]
    late = [p for p in valued if p["round"] >= 3 and p["value_rank"] <= STEAL_MAX_VALUE_RANK]
    early = [p for p in valued if p["round"] <= 4]
    steal = max(late, key=lambda p: (p["value"], p["season_points"]), default=None)
    bust = min(early, key=lambda p: (p["value"], p["season_points"]), default=None)
    if steal and steal["value"] <= 0:
        steal = None
    if bust and bust["value"] >= 0:
        bust = None
    return steal, bust


def _rank(values: dict[str, float | None], owner_id: str, *, descending: bool) -> int | None:
    present = {k: v for k, v in values.items() if v is not None}
    if owner_id not in present:
        return None
    mine = present[owner_id]
    better = sum(1 for v in present.values() if (v > mine if descending else v < mine))
    return better + 1


# ---------------------------------------------------------------------------
# The main build
# ---------------------------------------------------------------------------


def build_wrapped(
    season: int,
    *,
    team_weeks: Sequence[dict],
    roster_rows: Sequence[dict],
    draft_picks: Sequence[dict],
    drafts_by_season: dict[int, Sequence[dict]],
    players: dict,
    owner_payloads: dict[str, dict],
    standings: Sequence[dict],
    slot_counts: dict[int, int],
    regular_season_weeks: int | None,
    playoff_team_count: int | None,
) -> dict | None:
    """Return the Wrapped payload, or None until the regular season is final."""
    rows = season_rows(team_weeks, season, regular_season_weeks or 0)
    if not is_regular_season_final(rows, regular_season_weeks):
        return None
    R = int(regular_season_weeks)
    playoff_teams = playoff_team_count or 6
    owner_ids = sorted({r["owner_id"] for r in rows if r.get("owner_id")})
    standings_by_id = {s["owner_id"]: s for s in standings if s.get("owner_id") in owner_ids}
    owner_ids = [o for o in owner_ids if o in standings_by_id and o in owner_payloads]
    reg_rosters = [
        r for r in roster_rows
        if r["season"] == season and r["week"] <= R and r.get("owner_id") in owner_ids
    ]
    if not reg_rosters:
        # A refresh with "skip rosters" has no lineups. Building now would
        # publish a wrap without MVPs, benches or draft points, so keep the
        # last complete one instead.
        log.info("Wrapped skipped: no %s lineup data in this refresh", season)
        return None
    clean_slots = {int(k): int(v) for k, v in (slot_counts or {}).items() if int(k) not in (BENCH_SLOT, IR_SLOT)}

    # -- league context ---------------------------------------------------
    week_scores: dict[int, list[float]] = defaultdict(list)
    for r in rows:
        week_scores[r["week"]].append(r["score"])
    week_median = {w: median(v) for w, v in week_scores.items()}
    week_top = {w: max(v) for w, v in week_scores.items()}
    week_bottom = {w: min(v) for w, v in week_scores.items()}

    rows_by_owner: dict[str, list[dict]] = defaultdict(list)
    for r in rows:
        rows_by_owner[r["owner_id"]].append(r)
    rosters_by_owner: dict[str, list[dict]] = defaultdict(list)
    for r in reg_rosters:
        rosters_by_owner[r["owner_id"]].append(r)

    lineups = {
        o: lineup_analysis(
            rosters_by_owner[o], players, clean_slots, {g["week"]: g for g in rows_by_owner[o]}
        )
        for o in owner_ids
    }
    draft_by_owner = draft_analysis(draft_picks, reg_rosters, players)
    drafted_ids = {o: {p["player_id"] for p in draft_by_owner.get(o, [])} for o in owner_ids}
    draft_share = {}
    for o in owner_ids:
        lu = lineups.get(o)
        if lu and lu["started_points"]:
            from_draft = sum(v for k, v in lu["started_points_by_player"].items() if int(k) in drafted_ids[o])
            draft_share[o] = round(from_draft / lu["started_points"], 3)

    crowns = Counter(r["owner_id"] for r in rows if r["score"] == week_top[r["week"]])
    basements = Counter(r["owner_id"] for r in rows if r["score"] == week_bottom[r["week"]])
    close_wins = Counter(r["owner_id"] for r in rows if r["result"] == "W" and abs(r["score"] - r["opponent_score"]) < CLOSE_GAME)
    close_losses = Counter(r["owner_id"] for r in rows if r["result"] == "L" and abs(r["score"] - r["opponent_score"]) < CLOSE_GAME)

    metric = {
        "points_for": {o: standings_by_id[o].get("points_for") for o in owner_ids},
        "points_against": {o: standings_by_id[o].get("points_against") for o in owner_ids},
        "high_score": {o: standings_by_id[o].get("high_score") for o in owner_ids},
        "low_score": {o: standings_by_id[o].get("low_score") for o in owner_ids},
        "score_stdev": {o: standings_by_id[o].get("score_stdev") for o in owner_ids},
        "schedule_luck": {o: standings_by_id[o].get("schedule_luck") for o in owner_ids},
        "games_150_plus": {o: standings_by_id[o].get("games_150_plus") for o in owner_ids},
        "all_play_win_pct": {o: standings_by_id[o].get("all_play_win_pct") for o in owner_ids},
        "bench_regret": {o: (lineups[o] or {}).get("bench_regret") for o in owner_ids},
        "efficiency": {
            o: (round(lineups[o]["started_points"] / (lineups[o]["started_points"] + lineups[o]["bench_regret"]), 3)
                if lineups[o] and lineups[o]["started_points"] else None)
            for o in owner_ids
        },
        "draft_share": {o: draft_share.get(o) for o in owner_ids},
        "crowns": {o: crowns.get(o, 0) for o in owner_ids},
        "basements": {o: basements.get(o, 0) for o in owner_ids},
    }

    def rank(key, o, descending=True):
        return _rank(metric[key], o, descending=descending)

    # Badges: who led the league in what. (key, metric, descending)
    badge_defs = [
        ("most_points", "points_for", True),
        ("fewest_points", "points_for", False),
        ("most_points_against", "points_against", True),
        ("highest_week", "high_score", True),
        ("lowest_week", "low_score", False),
        ("most_consistent", "score_stdev", False),
        ("wildest", "score_stdev", True),
        ("most_crowns", "crowns", True),
        ("most_basements", "basements", True),
        ("most_bench_regret", "bench_regret", True),
        ("best_lineups", "efficiency", True),
        ("most_150", "games_150_plus", True),
        ("draft_loyalist", "draft_share", True),
        ("waiver_hawk", "draft_share", False),
    ]

    # -- per owner ---------------------------------------------------------
    owners_out: dict[str, dict] = {}
    archetype_candidates: list[tuple[float, str, str]] = []
    for o in owner_ids:
        st = standings_by_id[o]
        payload = owner_payloads[o]
        games = rows_by_owner[o]
        results = [g["result"] for g in games]
        lu = lineups.get(o)
        seed = st.get("playoff_seed") or st.get("rank")
        data: dict[str, dict] = {}
        score: dict[str, float] = {}

        data["opener"] = {
            "team_name": clean_team_name(st.get("team_name")),
            "record": st.get("record"),
            "wins": st.get("wins"),
            "losses": st.get("losses"),
            "ties": st.get("ties"),
            "seed": seed,
            "made_playoffs": bool(seed and seed <= playoff_teams),
            "bye": bool(seed and seed <= 2),
            "points_for": r1(st.get("points_for")),
            "points_rank": rank("points_for", o),
            "avg_score": r1(st.get("avg_score")),
            "league_size": len(owner_ids),
            "playoff_teams": playoff_teams,
        }

        weekly = []
        for g in games:
            w = g["week"]
            weekly.append({
                **_game(g),
                "median": r2(week_median[w]),
                "week_rank": 1 + sum(1 for s in week_scores[w] if s > g["score"]),
                "top_score": g["score"] == week_top[w],
            })
        best = max(weekly, key=lambda g: g["score"])
        worst = min(weekly, key=lambda g: g["score"])
        data["rollercoaster"] = {"weeks": weekly, "best": best, "worst": worst, "crowns": crowns.get(o, 0),
                                 "above_median": sum(1 for g in weekly if g["score"] > g["median"])}

        longest_w, longest_l = _streaks(results)
        data["streak"] = {"results": results, "longest_win": longest_w, "longest_loss": longest_l}
        score["streak"] = min(1.0, max(longest_w, longest_l) / 7) if max(longest_w, longest_l) >= 4 else 0.2

        losses = [g for g in weekly if g["result"] == "L"]
        wins = [g for g in weekly if g["result"] == "W"]
        closest_loss = min(losses, key=lambda g: g["margin"], default=None)
        closest_win = min(wins, key=lambda g: g["margin"], default=None)
        biggest_win = max(wins, key=lambda g: g["margin"], default=None)
        worst_loss = max(losses, key=lambda g: g["margin"], default=None)
        data["heartbreak"] = {
            "closest_loss": closest_loss, "closest_win": closest_win,
            "biggest_win": biggest_win, "worst_loss": worst_loss,
            "close_losses": close_losses.get(o, 0), "close_wins": close_wins.get(o, 0),
        }
        if closest_loss:
            m = closest_loss["margin"]
            score["heartbreak"] = 0.9 if m < 3 else 0.7 if m < 6 else 0.5 if m < CLOSE_GAME else 0.25
        elif closest_win:
            score["heartbreak"] = 0.5

        if lu:
            data["mvp"] = {
                "mvp": lu["mvp"], "ride_or_die": lu["ride_or_die"],
                "best_single_game": lu["best_single_game"], "top_players": lu["top_players"],
            }
            data["bench"] = {
                "regret": lu["bench_regret"],
                "per_week": r1(lu["bench_regret"] / max(1, len(games))),
                "rank": rank("bench_regret", o),
                "efficiency": metric["efficiency"][o],
                "efficiency_rank": rank("efficiency", o),
                "worst_week": lu["worst_lineup_week"],
                "painful_sit": lu["painful_sit"],
                "lineup_losses": lu["lineup_losses"],
                "weekly_regret": lu["weekly_regret"],
            }
            br = data["bench"]["rank"] or 99
            score["bench"] = min(1.0, 0.3 + 0.12 * len(lu["lineup_losses"]) + (0.3 if br == 1 else 0.15 if br <= 3 else 0))

        picks = sorted(draft_by_owner.get(o, []), key=lambda p: p["overall_pick"])
        if picks:
            steal, bust = _steal_and_bust(picks)
            data["draft"] = {
                "first_pick": picks[0],
                "picks": picks,
                "steal": steal,
                "bust": bust,
                "draft_share": draft_share.get(o),
                "draft_share_rank": rank("draft_share", o),
            }
            score["draft"] = 0.4 + (0.25 if steal and steal["value"] >= 40 else 0.1 if steal else 0) + (0.25 if bust and bust["value"] <= -40 else 0.1 if bust else 0)

        exp_w = st.get("expected_wins")
        luck = st.get("schedule_luck")
        data["luck"] = {
            "wins": st.get("wins"), "losses": st.get("losses"), "record": st.get("record"),
            "expected_wins": r1(exp_w), "schedule_luck": r1(luck),
            "all_play_record": st.get("all_play_record"),
            "all_play_win_pct": st.get("all_play_win_pct"),
            "luck_rank": rank("schedule_luck", o),
            "points_against": r1(st.get("points_against")),
            "points_against_rank": rank("points_against", o),
            "luckiest_win": st.get("luckiest_win"),
            "worst_bad_beat": st.get("worst_bad_beat"),
        }
        score["luck"] = min(1.0, abs(luck or 0) / 3.5)

        # -- memory lane --------------------------------------------------
        timeline = payload.get("team_name_timeline") or []
        names: list[dict] = []
        for entry in sorted(timeline, key=lambda e: e["season"]):
            name = clean_team_name(entry.get("team_name"))
            if names and names[-1]["key"] == name.lower():
                names[-1]["last_season"] = entry["season"]
            else:
                names.append({"key": name.lower(), "name": name, "first_season": entry["season"], "last_season": entry["season"]})
        if len(names) >= 2:
            data["name_game"] = {"names": [{k: v for k, v in n.items() if k != "key"} for n in names]}
            score["name_game"] = min(1.0, 0.35 + 0.15 * (len(names) - 1))

        detail = {d["season"]: d for d in payload.get("seasons_detail") or []}
        past = [d for s, d in sorted(detail.items()) if s < season]
        first_season = payload.get("first_season") or season
        if past:
            first = detail.get(first_season) or past[0]
            first_draft = sorted(
                (p for p in drafts_by_season.get(first_season, []) if p.get("owner_id") == o),
                key=lambda p: p["overall_pick"],
            )
            data["time_machine"] = {
                "first_season": first_season,
                "seasons_played": payload.get("seasons_played"),
                "first": {
                    "team_name": clean_team_name(first.get("team_name")),
                    "record": first.get("record"),
                    "final_rank": first.get("final_rank"),
                    "first_pick": ({**_player(players, first_draft[0]["player_id"]), "round": first_draft[0]["round"],
                                    "overall_pick": first_draft[0]["overall_pick"]} if first_draft else None),
                },
                "now": {
                    "team_name": data["opener"]["team_name"],
                    "record": st.get("record"),
                    "first_pick": data.get("draft", {}).get("first_pick"),
                },
                "career": {
                    "record": payload.get("record"),
                    "games": payload.get("games"),
                    "points_for": r1(payload.get("points_for")),
                    "high_score": payload.get("best_week"),
                    "playoff_appearances": payload.get("playoff_appearances"),
                    "championships": payload.get("championships"),
                },
            }
            score["time_machine"] = 0.6

            titles = [d["season"] for d in past if d.get("is_champion")]
            runner_ups = [d["season"] for d in past if d.get("is_runner_up")]
            thirds = [d["season"] for d in past if d.get("final_rank") == 3 and d["season"] not in titles + runner_ups]
            playoffs = [d["season"] for d in past if d.get("made_playoffs")]
            data["trophies"] = {
                "titles": titles,
                "runner_ups": runner_ups,
                "thirds": thirds,
                "playoff_seasons": playoffs,
                "past_seasons": [d["season"] for d in past],
                "seasons_since_title": (season - max(titles)) if titles else None,
                "best_finish": min((d["final_rank"] for d in past if d.get("final_rank")), default=None),
                "in_playoffs_now": data["opener"]["made_playoffs"],
            }
            score["trophies"] = 0.85 if titles else (0.55 if len(past) >= 4 else 0.3)

            prev = detail.get(season - 1)
            if prev:
                delta = (st.get("wins") or 0) - (prev.get("wins") or 0)
                data["mirror"] = {
                    "then": {"season": season - 1, "team_name": clean_team_name(prev.get("team_name")),
                             "record": prev.get("record"), "wins": prev.get("wins"),
                             "avg_score": r1(prev.get("avg_score")), "final_rank": prev.get("final_rank"),
                             "seed": prev.get("playoff_seed"), "made_playoffs": prev.get("made_playoffs"),
                             "is_champion": prev.get("is_champion"), "is_runner_up": prev.get("is_runner_up")},
                    "now": {"season": season, "team_name": data["opener"]["team_name"], "record": st.get("record"),
                            "wins": st.get("wins"), "avg_score": r1(st.get("avg_score")), "seed": seed,
                            "made_playoffs": data["opener"]["made_playoffs"]},
                    "win_change": delta,
                }
                score["mirror"] = min(1.0, abs(delta) / 7) if abs(delta) >= 3 else 0.15

        # -- rival --------------------------------------------------------
        rival = payload.get("rival") or {}
        rival_id = rival.get("rival_owner_id")
        if not rival_id:
            nem = (payload.get("head_to_head") or {}).get("nemesis") or {}
            rival_id = nem.get("opponent_owner_id")
            rival = {"rival_owner_id": rival_id, "rival_name": nem.get("opponent_name"),
                     "record": nem.get("record"), "wins": nem.get("wins"), "losses": nem.get("losses"),
                     "meetings": nem.get("games")}
        if rival_id:
            this_year = [_game(g) for g in games if g.get("opponent_owner_id") == rival_id]
            data["rival"] = {
                "owner_id": rival_id,
                "name": rival.get("rival_name"),
                "team_name": clean_team_name(standings_by_id.get(rival_id, {}).get("team_name")),
                "all_time": {"record": rival.get("record"), "wins": rival.get("wins"),
                             "losses": rival.get("losses"), "meetings": rival.get("meetings")},
                "this_year": this_year,
            }
            swept = this_year and len({g["result"] for g in this_year}) == 1 and len(this_year) >= 2
            score["rival"] = 0.45 + (0.2 if this_year else 0) + (0.2 if swept else 0)

        badges = [
            {"key": key, "value": metric[m][o]}
            for key, m, desc in badge_defs
            if metric[m][o] is not None and rank(m, o, desc) == 1
        ]
        if badges:
            data["badges"] = {"badges": badges[:4]}
            score["badges"] = min(1.0, 0.3 + 0.2 * len(badges))

        # -- archetype candidates --------------------------------------------
        def cand(key, strength, o=o):
            if strength > 0:
                archetype_candidates.append((round(strength, 4), o, key))

        win_pct = st.get("win_pct") or 0
        if luck is not None:
            cand("lucky", luck / 3 if luck >= 1.5 else 0)
            cand("cursed", -luck / 3 if luck <= -1.5 else 0)
        pr = rank("points_for", o)
        cand("juggernaut", 1.0 if pr == 1 and win_pct >= 0.5 else 0.6 if pr == 2 and win_pct >= 0.6 else 0)
        sd_hi, sd_lo = rank("score_stdev", o), rank("score_stdev", o, descending=False)
        cand("boom_bust", 0.8 if sd_hi == 1 else 0.5 if sd_hi == 2 else 0)
        cand("metronome", 0.8 if sd_lo == 1 else 0.5 if sd_lo == 2 else 0)
        br, er = rank("bench_regret", o), rank("efficiency", o)
        cand("overthinker", 0.8 if br == 1 else 0.5 if br == 2 else 0)
        cand("savant", 0.75 if er == 1 else 0.45 if er == 2 else 0)
        dlo, dhi = rank("draft_share", o, descending=False), rank("draft_share", o)
        cand("waiver_hawk", 0.7 if dlo == 1 else 0.45 if dlo == 2 else 0)
        cand("draft_guru", 0.7 if dhi == 1 else 0.45 if dhi == 2 else 0)
        cw, cl = close_wins.get(o, 0), close_losses.get(o, 0)
        cand("closer", 0.35 + 0.1 * cw if cw >= 3 else 0)
        cand("heartbreak_kid", 0.35 + 0.1 * cl if cl >= 3 else 0)
        if "mirror" in data:
            d = data["mirror"]["win_change"]
            cand("free_fall", -d / 9 if d <= -4 else 0)
            cand("glow_up", d / 9 if d >= 4 else 0)
            # Same losing record as last year: running hard, going nowhere.
            cand("treadmill", 0.3 if abs(d) <= 1 and win_pct < 0.5 else 0)
        # Quieter cards, so every owner ends up with one of their own.
        cand("first_out", 0.4 if seed == playoff_teams + 1 else 0)
        cand("grinder", 0.2 if win_pct >= 0.5 else 0)
        cand("long_winter", 0.12 if win_pct < 0.5 else 0)

        owners_out[o] = {
            "owner_id": o,
            "name": payload.get("name") or o,
            "team_name": data["opener"]["team_name"],
            "data": data,
            "scores": {k: round(v, 3) for k, v in score.items()},
        }

    # -- archetypes: strongest claim wins, each type used once -------------
    assigned: dict[str, dict] = {}
    used: set[str] = set()
    for strength, o, key in sorted(archetype_candidates, key=lambda c: (-c[0], c[1], c[2])):
        if o in assigned or key in used:
            continue
        assigned[o] = {"key": key, "strength": strength}
        used.add(key)
    # Anyone still without a card takes the first unused one, so no two owners
    # share a card (there are more cards than teams).
    for o in owner_ids:
        if o not in assigned:
            key = next((k for k in ARCHETYPE_KEYS if k not in used), "grinder")
            assigned[o] = {"key": key, "strength": 0.05}
            used.add(key)

    # -- pick each owner's scenes ---------------------------------------------
    # League order is ESPN's playoff seeding (division winners first), then rank.
    order_by_rank = sorted(
        owner_ids,
        key=lambda o: (standings_by_id[o].get("playoff_seed") or 99, standings_by_id[o].get("rank") or 99, o),
    )
    picked: dict[str, list[str]] = {}
    for o in owner_ids:
        entry = owners_out[o]
        data, score = entry["data"], entry["scores"]
        data["archetype"] = assigned[o]
        data["share"] = {}
        data["letter"] = {}
        optional = sorted(
            (s for s in ARC if s in data and s not in CORE_SCENES),
            key=lambda s: (-score.get(s, 0), ARC.index(s)),
        )
        # Memory lane is part of the brief: keep the time machine when there is a past.
        must = [s for s in CORE_SCENES if s in data] + (["time_machine"] if "time_machine" in data else [])
        extra = [s for s in optional if s not in must and score.get(s, 0) >= 0.3]
        picked[o] = must + extra[: max(0, MAX_SCENES - len(must))]
        # Everyone with a past also gets their trophy shelf (titles, seconds,
        # thirds), on top of the scenes above so it never pushes one out.
        if "trophies" in data and "trophies" not in picked[o]:
            picked[o].append("trophies")

    # -- headlines: the most notable scene, spread so wraps open differently --
    headlines: dict[str, str | None] = {}
    uses: Counter = Counter()
    claims = sorted(
        ((owners_out[o]["scores"].get(s, 0), o, s) for o in owner_ids for s in picked[o]
         if s not in CORE_SCENES and s != "time_machine"),
        key=lambda c: (-c[0], c[1], ARC.index(c[2])),
    )
    for _strength, o, s in claims:
        if o in headlines or uses[s] >= HEADLINE_REPEAT:
            continue
        headlines[o] = s
        uses[s] += 1
    for theme, o in enumerate(sorted(owner_ids)):
        entry = owners_out[o]
        headline = headlines.get(o)
        scenes = [s for s in ARC if s in picked[o]]
        if headline:
            scenes.remove(headline)
            scenes.insert(scenes.index("opener") + 1, headline)
        entry["scenes"] = scenes
        entry["headline"] = headline
        entry["theme"] = theme % THEME_COUNT
        entry["archetype"] = assigned[o]
        entry["rank"] = standings_by_id[o].get("rank")
        entry["data"] = {k: v for k, v in entry["data"].items() if k in scenes}

    league = _league_payload(season, rows, owners_out, standings_by_id, order_by_rank, lineups,
                             draft_by_owner, assigned, playoff_teams, players)
    return {
        "season": season,
        "edition": "regular_season",
        "regular_season_weeks": R,
        "is_final": True,
        "league": league,
        "order": order_by_rank,
        "owners": owners_out,
    }


def _league_payload(season, rows, owners_out, standings_by_id, order, lineups, draft_by_owner,
                    assigned, playoff_teams, players) -> dict:
    scores = [r["score"] for r in rows]
    games = {r["matchup_id"]: r for r in rows if r["result"] in ("W", "T")}
    high = max(rows, key=lambda r: r["score"])
    low = min(rows, key=lambda r: r["score"])
    blowout = max(games.values(), key=lambda r: r["score"] - r["opponent_score"])
    closest = min(games.values(), key=lambda r: abs(r["score"] - r["opponent_score"]))

    def team(o):
        return {"owner_id": o, "name": owners_out[o]["name"], "team_name": owners_out[o]["team_name"]}

    def game(r):
        return {**team(r["owner_id"]), "week": r["week"], "score": r2(r["score"]),
                "opponent": team(r["opponent_owner_id"]) if r.get("opponent_owner_id") in owners_out else None,
                "opponent_score": r2(r["opponent_score"]),
                "margin": r2(abs(r["score"] - r["opponent_score"]))}

    lucky = sorted(order, key=lambda o: -(standings_by_id[o].get("schedule_luck") or 0))
    standings = [
        {**team(o), "rank": standings_by_id[o].get("rank"), "seed": standings_by_id[o].get("playoff_seed"),
         "record": standings_by_id[o].get("record"), "points_for": r1(standings_by_id[o].get("points_for"))}
        for o in order
    ]
    bench_total = sum((lu or {}).get("bench_regret") or 0 for lu in lineups.values())
    worst_bench = max(
        ((o, lu["worst_lineup_week"]) for o, lu in lineups.items() if lu and lu.get("worst_lineup_week")),
        key=lambda x: x[1]["regret"], default=(None, None),
    )
    player_owner_pts: Counter = Counter()
    started_by: dict[str, set] = defaultdict(set)
    for o, lu in lineups.items():
        if not lu:
            continue
        for pid, pts in lu["started_points_by_player"].items():
            player_owner_pts[(pid, o)] += pts
            started_by[pid].add(o)
    top_player = max(player_owner_pts.items(), key=lambda kv: kv[1], default=None)
    journeyman = max(started_by.items(), key=lambda kv: (len(kv[1]), kv[0]), default=None)

    steals, busts = [], []
    for o, picks in draft_by_owner.items():
        if o not in owners_out:
            continue
        s, b = _steal_and_bust(picks)
        if s:
            steals.append({**s, "owner": team(o)})
        if b:
            busts.append({**b, "owner": team(o)})
    crowns = Counter(r["owner_id"] for r in rows if r["score"] == max(x["score"] for x in rows if x["week"] == r["week"]))

    return {
        "totals": {
            "points": r1(sum(scores)), "games": len(games), "average": r1(sum(scores) / len(scores)),
            "games_150_plus": sum(1 for s in scores if s >= 150), "games_under_100": sum(1 for s in scores if s < 100),
            "teams": len(order),
        },
        "standings": standings,
        "playoff_teams": playoff_teams,
        "highest": game(high),
        "lowest": game(low),
        "blowout": game(blowout),
        "closest": game(closest),
        "luckiest": {**team(lucky[0]), "record": standings_by_id[lucky[0]].get("record"),
                     "all_play_record": standings_by_id[lucky[0]].get("all_play_record"),
                     "schedule_luck": r1(standings_by_id[lucky[0]].get("schedule_luck"))},
        "unluckiest": {**team(lucky[-1]), "record": standings_by_id[lucky[-1]].get("record"),
                       "all_play_record": standings_by_id[lucky[-1]].get("all_play_record"),
                       "schedule_luck": r1(standings_by_id[lucky[-1]].get("schedule_luck"))},
        "crowns": [{**team(o), "weeks": n} for o, n in crowns.most_common(3)],
        "bench": {"total": r1(bench_total),
                  "worst": ({**team(worst_bench[0]), **worst_bench[1]} if worst_bench[0] else None)},
        "top_player": ({**_player(players, int(top_player[0][0])), "points": r1(top_player[1]), "owner": team(top_player[0][1])}
                       if top_player else None),
        "journeyman": ({**_player(players, int(journeyman[0])), "teams": len(journeyman[1])}
                       if journeyman and len(journeyman[1]) >= 2 else None),
        "steal": max(steals, key=lambda p: p["value"], default=None),
        "bust": min(busts, key=lambda p: p["value"], default=None),
        "archetypes": [{**team(o), "key": assigned[o]["key"]} for o in order],
    }


# ---------------------------------------------------------------------------
# Entry points
# ---------------------------------------------------------------------------


def from_assembled(assembled: dict) -> dict | None:
    season = assembled["current_season"]
    meta = assembled["season_data"][season]["meta"]
    return build_wrapped(
        season,
        team_weeks=assembled["team_weeks"],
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


def from_data_dir(data_dir: Path) -> dict | None:
    """Rebuild Wrapped from already-published data/ (no ESPN needed)."""
    def read(rel):
        return json.loads((data_dir / rel).read_text(encoding="utf-8"))

    meta = read("meta.json")
    season = meta["current_season"]
    season_payload = read(f"seasons/{season}.json")
    smeta = season_payload["meta"]
    owners = read("owners.json")
    payloads = {o["owner_id"]: read(f"owners/{o['owner_id']}.json") for o in owners}
    drafts = {}
    for s in meta["seasons"]:
        path = data_dir / f"drafts/{s}.json"
        if path.exists():
            drafts[s] = json.loads(path.read_text(encoding="utf-8"))
    roster_path = data_dir / f"rosters/{season}.json"
    rosters = json.loads(roster_path.read_text(encoding="utf-8")) if roster_path.exists() else []
    players = {p["player_id"]: p for p in read("players.json")}
    return build_wrapped(
        season,
        team_weeks=read("team_weeks.json"),
        roster_rows=rosters,
        draft_picks=drafts.get(season, []),
        drafts_by_season=drafts,
        players=players,
        owner_payloads=payloads,
        standings=season_payload["standings"],
        slot_counts=smeta.get("lineup_slot_counts") or {},
        regular_season_weeks=smeta.get("regular_season_weeks"),
        playoff_team_count=smeta.get("playoff_team_count"),
    )
