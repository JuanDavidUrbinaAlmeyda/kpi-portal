"""Every indicator against figures worked out by hand on a few rows."""

from datetime import date

import pytest
from sqlalchemy import insert

from app import tables as t
from app.catalog import catalog
from app.queries import headline, indicator_rows, options

D = date(2026, 1, 1)


def deal(id, sector, owner, stage, amount, year=None, month=None):
    return dict(
        id=id,
        client="C",
        sector=sector,
        owner=owner,
        stage=stage,
        amount=amount,
        opened_on=D,
        closed_on=None,
        closed_year=year,
        closed_month=month,
    )


def project(id, sector, manager, contract, budget, finished=None, on_time=None):
    return dict(
        id=id, name=f"Project {id}", client="C", sector=sector, manager=manager, contract=contract, budget=budget, started_on=D, due_on=D,
        finished_on=D if finished else None, finished_year=2026 if finished else None, finished_month=finished, on_time=on_time,
    )  # fmt: skip


def line(id, project_id, month, amount, year=2026, **more):
    return dict(id=id, project_id=project_id, year=year, month=month, amount=amount, **more)


def incident(id, site, kind, month, weekday, hour, recordable=0, lost_days=0):
    return dict(
        id=id,
        site=site,
        kind=kind,
        happened_on=D,
        year=2026,
        month=month,
        weekday=weekday,
        hour=hour,
        recordable=recordable,
        lost_days=lost_days,
    )


ROWS = {
    t.calendar: [{"year": 2026, "month": m} for m in (1, 2, 3)] + [{"year": 2025, "month": 12}],
    t.deals: [
        deal("1", "food", "Ana", "won", 100, 2026, 1),
        deal("2", "food", "Luis", "won", 300, 2026, 3),
        deal("3", "energy", "Ana", "lost", 900, 2026, 1),
        deal("4", "energy", "Ana", "won", 50, 2026, 3),
        deal("5", "energy", "Ana", "won", 7000, 2025, 12),
        deal("6", "food", "Ana", "lead", 40),
        deal("7", "food", "Luis", "negotiation", 60),
        deal("8", "energy", "Luis", "negotiation", 10),
    ],
    t.projects: [
        project("P1", "food", "Ben", 1000, 800, finished=2, on_time=1),
        project("P2", "energy", "Ines", 2000, 1600, finished=3, on_time=0),
        project("P3", "food", "Ines", 500, 400),
    ],
    t.project_invoices: [
        line("F0", "P1", 12, 400, year=2025),
        line("F1", "P1", 1, 600),
        line("F2", "P2", 2, 1000),
        line("F3", "P2", 3, 400),
    ],
    t.project_costs: [
        line("C0", "P1", 12, 200, year=2025, category="labor"),
        line("C1", "P1", 1, 450, category="labor"),
        line("C2", "P2", 2, 700, category="materials"),
        line("C3", "P2", 3, 450, category="labor"),
    ],
    t.incidents: [
        incident("I1", "East", "cut", 1, 1, 8, recordable=1, lost_days=3),
        incident("I2", "East", "cut", 3, 5, 15),
        incident("I3", "West", "fall", 3, 5, 17, recordable=1, lost_days=4),
        incident("I4", "West", "fall", 3, 5, 19),
    ],
    t.site_hours: [{"site": s, "year": 2026, "month": m, "hours": h} for s, h in (("East", 10000), ("West", 30000)) for m in (1, 2, 3)],
}

# Values in the order of the catalog's output columns.
EXPECTED = {
    "won_value": [[450]],
    "win_rate": [[3 / 4]],
    "won_by_month": [[1, 100], [2, 0], [3, 350]],
    "win_rate_by_month": [[1, 1 / 2], [2, 1 / 2], [3, 3 / 4]],
    "pipeline_by_stage": [["lead", 1, 40], ["negotiation", 2, 70]],
    "won_by_sector": [["food", 2, 400], ["energy", 1, 50]],
    "won_by_owner": [["Luis", 300, 1], ["Ana", 150, 2 / 3]],
    "margin": [[(2000 - 1600) / 2000]],
    "on_time": [[1 / 2]],
    "margin_by_month": [[1, 150 / 600], [2, 450 / 1600], [3, 400 / 2000]],
    "on_time_by_month": [[1, None], [2, 1], [3, 1 / 2]],
    "invoiced_and_cost": [[1, 600, 450], [2, 1000, 700], [3, 400, 450]],
    # P2 has used 72% of its budget for 70% of the work. P1 is the other way round: 81% for 100%.
    "spent_and_progress": [
        ["P2", "Project P2", "Ines", 1600, 1150, 1400 / 2000, 1150 / 1600],
        ["P1", "Project P1", "Ben", 800, 650, 1, 650 / 800],
    ],
    "cost_by_category": [["labor", 900], ["materials", 700]],
    "margin_by_sector": [["food", 600, 1 / 4], ["energy", 1400, 250 / 1400]],
    "incident_rate": [[200000 * 2 / 120000]],
    "lost_days": [[7]],
    "rate_by_month": [[1, 5], [2, 2.5], [3, 200000 * 2 / 120000]],
    "lost_days_by_month": [[1, 3], [2, 0], [3, 4]],
    "incidents_by_time": [[1, 1, 1], [5, 4, 2], [5, 5, 1]],
    "incidents_by_site": [["East", 2, 3], ["West", 2, 4]],
    "incidents_by_kind": [["cut", 2, 3], ["fall", 2, 4]],
}

FILTERED = [
    ("won_value", {"sector": "food"}, [[400]]),
    ("won_value", {"sector": "food", "owner": "Ana"}, [[100]]),
    ("win_rate_by_month", {"owner": "Luis"}, [[1, None], [2, None], [3, 1]]),
    ("won_by_sector", {"sector": "food", "owner": "Ana"}, [["food", 1, 100], ["energy", 1, 50]]),  # keeps the other bars to compare
    ("margin", {"manager": "Ben"}, [[1 / 4]]),
    ("margin_by_sector", {"manager": "Ines"}, [["energy", 1400, 250 / 1400]]),
    ("incident_rate", {"site": "East"}, [[200000 * 1 / 30000]]),
    ("incident_rate", {"kind": "fall"}, [[200000 * 1 / 120000]]),  # the hours don't depend on the type
    ("lost_days", {"site": "East", "kind": "fall"}, [[0]]),
]

INDICATORS = {i.id: i for area in catalog().values() for i in area.indicators}


@pytest.fixture
def connection(engine):
    with engine.begin() as connection:
        for table, rows in ROWS.items():
            connection.execute(insert(table), rows)
    with engine.connect() as connection:
        yield connection


def check(connection, id, filters, expected):
    indicator = INDICATORS[id]
    rows = indicator_rows(connection, indicator, 2026, filters)
    names = [o.name for o in indicator.output]
    assert all(list(row) == names for row in rows), f"{id} returns other columns than its entry says"
    assert len(rows) == len(expected)
    for row, wanted in zip(rows, expected, strict=True):
        assert list(row.values()) == [pytest.approx(v) if isinstance(v, float) else v for v in wanted]


def test_no_indicator_is_left_without_a_hand_checked_figure():
    assert set(EXPECTED) == set(INDICATORS)


def test_every_indicator(connection):
    for id, expected in EXPECTED.items():
        check(connection, id, {}, expected)


def test_filters(connection):
    for id, filters, expected in FILTERED:
        check(connection, id, filters, expected)


def test_a_filter_value_is_never_read_as_sql(connection):
    check(connection, "won_value", {"owner": "Ana' OR '1'='1"}, [[0]])


def test_filter_options(connection):
    assert options(connection, catalog()["sales"]) == {"sector": ["energy", "food"], "owner": ["Ana", "Luis"]}


def test_a_yearly_sum_is_compared_with_the_months_that_have_passed(connection):
    found = headline(connection, INDICATORS["won_value"], 2026, {})
    assert found == {"value": 450, "target": pytest.approx(8_000_000 * 11 / 12), "on_target": False}


def test_a_company_target_is_not_used_for_one_part(connection):
    assert headline(connection, INDICATORS["won_value"], 2026, {"sector": "food"})["target"] is None
    assert headline(connection, INDICATORS["win_rate"], 2026, {"sector": "food"})["target"] == 0.45


def test_less_is_better_for_safety(connection):
    assert headline(connection, INDICATORS["lost_days"], 2026, {})["on_target"] is True
    assert headline(connection, INDICATORS["incident_rate"], 2026, {"site": "East"})["on_target"] is False
