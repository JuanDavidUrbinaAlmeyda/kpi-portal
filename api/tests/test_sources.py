"""Cleaning: every row is loaded, repeated or set aside, and nobody guesses."""

import json

import pandas as pd
import pytest
from openpyxl import Workbook

from app.settings import SOURCES
from app.sources import amounts, clean_all, clean_crm, clean_ledger, clean_safety, clients, dates, records

HEADER = "Deal,Client,Sector,Owner,Stage,Amount,Opened,Closed\n"


def crm(tmp_path, *lines: str):
    (tmp_path / "crm_export.csv").write_text(HEADER + "\n".join(lines) + "\n", encoding="utf-8")
    return clean_crm(tmp_path)


def test_dates_in_every_known_format_mean_the_same_day():
    found = dates(pd.Series(["2026-03-04", "03/04/2026", "4 Mar 2026"]))
    assert found.dt.strftime("%Y-%m-%d").tolist() == ["2026-03-04"] * 3


def test_a_date_that_does_not_exist_stays_empty():
    assert dates(pd.Series(["31/02/2026", "", "soon"])).isna().all()


def test_amounts_lose_their_signs_and_commas():
    assert amounts(pd.Series(["$84,000", "84,000.00", "84000", 84000])).tolist() == [84000] * 4


def test_client_spellings_become_one_name():
    found = clients(pd.Series(["ALDER & FINCH FOODS", "Alder and Finch  Foods", "Alder & Finch Foods Inc."]))
    assert set(found) == {"Alder & Finch Foods"}


def test_a_deal_exported_twice_is_loaded_once_even_if_it_is_written_differently(tmp_path):
    out = crm(
        tmp_path,
        'D-1,Halden Dairy,Food,Ana,Won,"$1,000",2026-01-05,2026-02-01',
        "D-1,HALDEN DAIRY,Food,Ana,Closed won,1000,01/05/2026,1 Feb 2026",
    )
    assert (out.read, out.repeated, out.loaded, out.issues) == (2, 1, 1, [])


def test_the_same_deal_with_two_amounts_needs_a_person(tmp_path):
    out = crm(
        tmp_path, "D-1,Halden Dairy,Food,Ana,Won,1000,2026-01-05,2026-02-01", "D-1,Halden Dairy,Food,Ana,Won,2000,2026-01-05,2026-02-01"
    )
    assert out.issues == [{"ref": "D-1", "reason": "conflict", "detail": "D-1"}]
    assert out.tables["deals"]["amount"].tolist() == [1000]


@pytest.mark.parametrize(
    ("line", "reason"),
    [
        (",Halden Dairy,Food,Ana,Lead,1000,2026-01-05,", "no_id"),
        ("D-1,Unheard Of,Food,Ana,Lead,1000,2026-01-05,", "unknown_client"),
        ("D-1,Halden Dairy,Space,Ana,Lead,1000,2026-01-05,", "unknown_sector"),
        ("D-1,Halden Dairy,Food,Ana,Paused,1000,2026-01-05,", "unknown_stage"),
        ("D-1,Halden Dairy,Food,Ana,Lead,,2026-01-05,", "no_amount"),
        ("D-1,Halden Dairy,Food,Ana,Won,1000,2026-01-05,", "bad_date"),
        ("D-1,Halden Dairy,Food,Ana,Won,1000,2026-01-05,2026-01-01", "closes_before_opens"),
        ("D-1,Halden Dairy,Food,Ana,Won,1000,2026-01-05,2026-12-01", "after_cutoff"),
    ],
)
def test_a_deal_nobody_can_use_is_set_aside_with_its_reason(tmp_path, line, reason):
    out = crm(tmp_path, line)
    assert [i["reason"] for i in out.issues] == [reason]
    assert out.loaded == 0


def test_the_ledger_header_is_found_under_its_title_and_subtotals_are_not_costs(tmp_path):
    book = Workbook()
    sheet = book.active
    sheet.title = "Projects"
    for row in (
        ["A title"],
        [],
        ["Code", "Project", "Client", "Sector", "Manager", "Contract", "Budget", "Start", "Due", "Finished"],
        ["p 1", "Roof", "Halden Dairy", "food", "Ben", 1000, "800", "2026-01-01", "2026-05-01", "05/01/2026"],
        ["P-2", "Dock", "Kestrel Freight Ltd", "logistics", "Ben", 1000, 800, "2026-01-01", "2026-05-01", None],
    ):
        sheet.append(row)
    costs = book.create_sheet("Costs")
    for row in (
        ["Line", "Project", "Month", "Category", "Amount"],
        ["C-1", "P-1", "2026-01", "Labour", "1,200"],
        ["C-1", "P-1", "01/2026", "Labor", 1200],
        ["Subtotal", None, None, None, 1200],
        ["C-2", "P-9", "2026-01", "Labor", 10],
        ["C-3", "P-1", "2026-01", "Catering", 10],
    ):
        costs.append(row)
    invoices = book.create_sheet("Invoices")
    for row in (["Invoice", "Project", "Month", "Amount"], ["F-1", "P-2", "2026-02", 500], ["F-2", "P-2", "2027-01", 500]):
        invoices.append(row)
    book.save(tmp_path / "project_ledger.xlsx")

    out = clean_ledger(tmp_path)
    projects = out.tables["projects"].set_index("id")
    assert projects["client"].to_dict() == {"P-1": "Halden Dairy", "P-2": "Kestrel Freight"}
    assert projects["on_time"].to_dict() == {"P-1": 1, "P-2": None}
    assert out.tables["project_costs"][["id", "category", "amount", "month"]].to_dict("records") == [
        {"id": "C-1", "category": "labor", "amount": 1200, "month": 1}
    ]
    assert out.tables["project_invoices"]["id"].tolist() == ["F-1"]
    assert sorted(i["reason"] for i in out.issues) == ["after_cutoff", "subtotal", "unknown_category", "unknown_project"]
    assert (out.read, out.repeated, out.loaded) == (9, 1, 4)


def test_the_safety_log_accepts_both_clocks_and_yes_or_true(tmp_path):
    events = [
        {"ref": "I-1", "when": "2026-03-04 19:45", "type": "Laceration", "recordable": True, "lost_days": 2},
        {"ref": "I-1", "when": "03/04/2026 07:45 PM", "type": "Cut", "recordable": "yes", "lost_days": 2},
        {"ref": "I-2", "when": "last Tuesday", "type": "Cut", "recordable": "no", "lost_days": 0},
    ]
    site = {"site": "Easton", "hours": [{"month": "2026-03", "hours": "9,500"}], "events": events}
    (tmp_path / "safety_log.json").write_text(json.dumps({"sites": [site]}), encoding="utf-8")
    out = clean_safety(tmp_path)
    row = out.tables["incidents"].to_dict("records")[0]
    assert (row["kind"], row["weekday"], row["hour"], row["recordable"], row["lost_days"]) == ("cut", 3, 19, 1, 2)
    assert out.tables["site_hours"]["hours"].tolist() == [9500]
    assert (out.repeated, [i["reason"] for i in out.issues]) == (1, ["bad_date"])


def test_every_row_of_the_sample_files_is_accounted_for():
    for out in clean_all(SOURCES):
        assert sum(len(t) for t in out.tables.values()) == out.loaded, out.source
        assert out.loaded + out.repeated + len(out.issues) == out.read, out.source
        assert out.repeated and out.issues, f"{out.source} should have something to clean"


def test_an_empty_cell_reaches_the_database_as_nothing_and_not_as_nan(tmp_path):
    out = crm(tmp_path, "D-1,Halden Dairy,Food,Ana,Won,1000,2026-01-05,2026-02-01", "D-2,Halden Dairy,Food,Ana,Lead,1000,2026-01-05,")
    closed, still_open = records(out.tables["deals"])
    assert (closed["closed_year"], type(closed["closed_year"])) == (2026, int)
    assert still_open["closed_year"] is None and still_open["closed_on"] is None
