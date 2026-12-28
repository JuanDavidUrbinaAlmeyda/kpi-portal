from datetime import timedelta

import pytest
from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from sqlalchemy import func, select, update

from app import load as loading
from app import tables as t
from app.db import now


def test_nothing_is_open_without_signing_in(visit):
    browser = visit()
    assert browser.get("/api/session").json()["user"] is None
    for path in ("/api/overview", "/api/areas/sales", "/api/runs/latest"):
        assert browser.get(path).status_code == 401
    assert browser.post("/api/runs").status_code == 401


def test_a_session_says_who_it_is_and_never_carries_the_password(visit):
    answer = visit("grace").get("/api/session")
    assert answer.json()["user"] == {
        "email": "grace@northvale.example",
        "name": "Grace Lindqvist",
        "job": "general_manager",
        "areas": ["sales", "projects", "safety"],
        "can_run": True,
    }
    assert "password" not in answer.text


def test_wrong_password_and_unknown_email_get_the_same_answer(visit):
    browser = visit()
    known = browser.post("/api/sign-in", json={"email": "ben@northvale.example", "password": "no"})
    unknown = browser.post("/api/sign-in", json={"email": "who@northvale.example", "password": "no"})
    assert (known.status_code, known.json()) == (unknown.status_code, unknown.json()) == (401, {"code": "wrong_credentials"})


def test_five_failures_close_the_door_for_that_account(visit):
    browser = visit()
    wrong = {"email": "lucia@northvale.example", "password": "no"}
    assert [browser.post("/api/sign-in", json=wrong).status_code for _ in range(6)] == [401] * 5 + [429]
    right = {"email": "lucia@northvale.example", "password": "demo-2026"}
    assert browser.post("/api/sign-in", json=right).json() == {"code": "too_many_attempts"}
    visit("lucia")  # from another address the door is open


def test_the_cookie_is_for_the_server_only_and_the_database_keeps_its_hash(app, visit):
    browser = visit()
    answer = browser.post("/api/sign-in", json={"email": "omar@northvale.example", "password": "demo-2026"})
    header = answer.headers["set-cookie"].lower()
    assert "httponly" in header and "samesite=lax" in header
    with app.state.engine.connect() as connection:
        assert browser.cookies["kpi_session"] not in connection.scalars(select(t.sessions.c.token_hash)).all()


def test_signing_out_ends_the_session_for_good(visit):
    browser = visit("omar")
    token = browser.cookies["kpi_session"]
    browser.post("/api/sign-out")
    browser.cookies.set("kpi_session", token)
    assert browser.get("/api/overview").status_code == 401


def test_an_old_session_stops_working(app, visit):
    browser = visit("omar")
    with app.state.engine.begin() as connection:
        connection.execute(update(t.sessions).values(expires_at=now() - timedelta(minutes=1)))
    assert browser.get("/api/overview").status_code == 401


def test_the_safety_lead_reads_safety_and_nothing_else(visit):
    omar = visit("omar")
    assert [a["id"] for a in omar.get("/api/session").json()["areas"]] == ["safety"]
    overview = omar.get("/api/overview").json()
    assert {h["area"] for h in overview["headlines"]} == {"safety"}
    assert {s["source"] for s in overview["run"]["sources"]} == {i["source"] for i in overview["run"]["issues"]} == {"safety"}
    assert {c["area"] for c in overview["run"]["checks"]} == {"safety"}
    assert omar.get("/api/areas/safety").status_code == 200
    for area in ("sales", "projects"):
        answer = omar.get(f"/api/areas/{area}")
        assert (answer.status_code, answer.json()) == (403, {"code": "not_your_area"})
    assert omar.post("/api/runs").status_code == 403


def test_the_overview_has_the_six_headlines_and_two_are_off_target(visit):
    headlines = visit("grace").get("/api/overview").json()["headlines"]
    assert len(headlines) == 6
    assert {h["id"] for h in headlines if h["on_target"] is False} == {"margin", "lost_days"}
    assert all(len(h["trend"]) == 11 for h in headlines)


def test_an_area_answers_with_all_its_indicators_and_applies_the_filters(visit):
    grace = visit("grace")
    whole = grace.get("/api/areas/sales?year=2026").json()
    food = grace.get("/api/areas/sales?year=2026&sector=food").json()
    parts = {r["sector"]: r["value"] for r in whole["data"]["won_by_sector"]}
    assert food["filters"] == {"sector": "food"}
    assert food["headlines"]["won_value"]["value"] == parts["food"]
    assert sum(parts.values()) == whole["headlines"]["won_value"]["value"] == sum(r["value"] for r in whole["data"]["won_by_month"])
    assert food["data"]["won_by_sector"] == whole["data"]["won_by_sector"]


@pytest.mark.parametrize("query", ["year=1999", "year=x", "sector=space", "owner=' OR 1=1 --"])
def test_a_strange_question_is_refused(visit, query):
    assert visit("grace").get(f"/api/areas/sales?{query}").json() == {"code": "invalid"}


def test_what_does_not_exist_says_so(visit):
    grace = visit("grace")
    assert grace.get("/api/areas/secret").status_code == grace.get("/api/anything").status_code == 404


def test_one_figure_does_not_match_and_the_two_deals_behind_it_are_named(visit):
    checks = {c["check_id"]: c for c in visit("grace").get("/api/runs/latest").json()["checks"]}
    assert [id for id, c in checks.items() if c["records"]] == ["won_value_2026"]
    won = checks["won_value_2026"]
    assert len(won["records"]) == 2
    assert all(r["note"] == "negotiation" and r["portal"] is None for r in won["records"])
    assert won["report_value"] - won["portal_value"] == sum(r["report"] for r in won["records"])


def test_the_manager_can_run_the_load_again_and_nothing_changes(app, visit):
    grace = visit("grace")
    before = grace.get("/api/areas/projects").json()
    with app.state.engine.begin() as connection:  # as if the last run was a while ago
        connection.execute(update(t.runs).values(finished_at=now() - timedelta(hours=1)))
    run = grace.post("/api/runs").json()
    assert run["trigger"] == "person"
    assert grace.get("/api/areas/projects").json() == before


def test_two_runs_in_a_row_are_one(app, visit):
    grace = visit("grace")
    with app.state.engine.connect() as connection:
        count = select(func.count()).select_from(t.runs)
        grace.post("/api/runs")
        before = connection.scalar(count)
        connection.rollback()
        grace.post("/api/runs")
        assert connection.scalar(count) == before


def test_a_source_that_cannot_be_read_leaves_the_last_good_figures(app, visit, tmp_path):
    grace = visit("grace")
    before = grace.get("/api/overview").json()
    with app.state.engine.begin() as connection:
        connection.execute(update(t.runs).values(finished_at=now() - timedelta(hours=1)))
    with pytest.raises(FileNotFoundError):
        loading.load(app.state.engine, "schedule", tmp_path)
    assert grace.get("/api/overview").json()["headlines"] == before["headlines"]


def test_the_scheduled_job_needs_its_secret(visit):
    browser = visit()
    assert browser.get("/api/jobs/load").status_code == 401
    assert browser.get("/api/jobs/load", headers={"authorization": "Bearer wrong"}).status_code == 401
    assert browser.get("/api/jobs/load", headers={"authorization": "Bearer a-secret"}).status_code == 200


def test_the_migrations_and_the_tables_say_the_same(engine):
    with engine.connect() as connection:
        assert compare_metadata(MigrationContext.configure(connection), t.metadata) == []
