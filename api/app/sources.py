"""Reads the three exports and turns each one into clean tables.

Every row ends in one of three places: loaded, recognized as a repeat, or set aside with a reason. Nothing disappears.
"""

import json
from dataclasses import dataclass, field
from datetime import date, datetime
from pathlib import Path

import pandas as pd

from .settings import CUTOFF

SECTORS = {"food", "health", "logistics", "energy", "education"}
STAGES = {
    "lead": "lead",
    "proposal": "proposal",
    "proposal sent": "proposal",
    "negotiation": "negotiation",
    "in negotiation": "negotiation",
    "won": "won",
    "closed won": "won",
    "lost": "lost",
    "closed lost": "lost",
}
CATEGORIES = {
    "labor": "labor",
    "labour": "labor",
    "material": "materials",
    "materials": "materials",
    "subcontract": "subcontract",
    "sub-contract": "subcontract",
    "equipment": "equipment",
    "equipment hire": "equipment",
}
KINDS = {
    "cut": "cut",
    "laceration": "cut",
    "strain": "strain",
    "sprain": "strain",
    "slip or fall": "fall",
    "fall": "fall",
    "vehicle": "vehicle",
    "electrical": "electrical",
    "electric shock": "electrical",
}
CLIENTS = [
    "Alder & Finch Foods",
    "Halden Dairy",
    "Brightwater Clinics",
    "Juniper Dental Group",
    "Corvane Logistics",
    "Kestrel Freight",
    "Greywick Storage",
    "Dunmoor Energy",
    "Ironleaf Power",
    "Eastmere Schools",
    "Larkfield College",
]
DATE_FORMATS = ("%Y-%m-%d", "%m/%d/%Y", "%d %b %Y")
MOMENT_FORMATS = ("%Y-%m-%d %H:%M", "%m/%d/%Y %I:%M %p")
MONTH_FORMATS = ("%Y-%m", "%m/%Y")


@dataclass
class Cleaned:
    source: str
    file: str
    read: int = 0
    repeated: int = 0
    repaired: int = 0
    tables: dict[str, pd.DataFrame] = field(default_factory=dict)
    issues: list[dict[str, str]] = field(default_factory=list)

    @property
    def loaded(self) -> int:
        return self.read - self.repeated - len(self.issues)

    def set_aside(self, rows: pd.DataFrame, bad: pd.Series, reason: str, detail: str) -> pd.DataFrame:
        """Moves the bad rows to the list of issues and returns the others. `detail` is the column that shows the problem."""
        for _, row in rows[bad].iterrows():
            shown = row[detail]
            self.issues.append({"ref": str(row["id"] or "—"), "reason": reason, "detail": "" if pd.isna(shown) else str(shown).strip()})
        return rows[~bad]

    def drop_repeats(self, rows: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
        """Same id and same content is a repeat. Same id with other content needs a person, so the later one is set aside."""
        same = rows.duplicated(columns)
        self.repeated += int(same.sum())
        rows = rows[~same]
        return self.set_aside(rows, rows.duplicated("id"), "conflict", "id")


def text(values: pd.Series) -> pd.Series:
    """Any cell as text, with single spaces. Dates from Excel keep only their day."""
    plain = values.map(lambda v: "" if pd.isna(v) else f"{v:%Y-%m-%d}" if isinstance(v, date) else str(v))
    return plain.str.replace(r"\s+", " ", regex=True).str.strip()


def dates(values: pd.Series, formats: tuple[str, ...] = DATE_FORMATS) -> pd.Series:
    """Tries each known format. What fits none stays empty, so nobody guesses a date."""
    result = pd.Series(pd.NaT, index=values.index, dtype="datetime64[s]")
    for one in formats:
        result = result.fillna(pd.to_datetime(values, format=one, errors="coerce").astype("datetime64[s]"))
    return result


def amounts(values: pd.Series) -> pd.Series:
    return pd.to_numeric(text(values).str.replace(r"[$,]", "", regex=True), errors="coerce").round()


def client_key(name: str) -> str:
    words = name.casefold().replace("&", "and").replace(",", " ").replace(".", " ").split()
    return " ".join(w for w in words if w not in {"inc", "llc", "ltd"})


CLIENT_BY_KEY = {client_key(c): c for c in CLIENTS}


def clients(values: pd.Series) -> pd.Series:
    return text(values).map(lambda v: CLIENT_BY_KEY.get(client_key(v)))


def day(values: pd.Series) -> pd.Series:
    return values.map(lambda v: None if pd.isna(v) else v.date()).astype(object)


def part(values: pd.Series, name: str) -> pd.Series:
    """Year or month of a date, empty when there is no date."""
    return values.map(lambda v: None if pd.isna(v) else int(getattr(v, name))).astype(object)


def changed(raw: pd.Series, clean: pd.Series) -> pd.Series:
    return raw.map(lambda v: "" if pd.isna(v) else str(v)) != clean.map(lambda v: "" if pd.isna(v) else str(v))


def clean_crm(folder: Path) -> Cleaned:
    out = Cleaned("crm", "crm_export.csv")
    raw = pd.read_csv(folder / out.file, dtype=str, keep_default_na=False)
    out.read = len(raw)
    rows = pd.DataFrame(
        {
            "id": text(raw["Deal"]),
            "client": clients(raw["Client"]),
            "sector": text(raw["Sector"]).str.lower(),
            "owner": text(raw["Owner"]),
            "stage": text(raw["Stage"]).str.casefold().map(STAGES),
            "amount": amounts(raw["Amount"]),
            "opened": dates(raw["Opened"]),
            "closed": dates(raw["Closed"]),
            "raw_client": raw["Client"],
            "raw_stage": raw["Stage"],
            "raw_closed": raw["Closed"],
            "raw_opened": raw["Opened"],
            "raw_amount": raw["Amount"],
        }
    )
    rows["repaired"] = (
        changed(raw["Client"], rows["client"])
        | changed(raw["Amount"], rows["amount"].astype("Int64"))
        | changed(raw["Opened"], day(rows["opened"]))
        | changed(raw["Closed"], day(rows["closed"]))
    )
    rows["raw"] = rows["raw_opened"] + " → " + rows["raw_closed"]
    rows = out.set_aside(rows, rows["id"] == "", "no_id", "raw_client")
    rows = out.set_aside(rows, rows["client"].isna(), "unknown_client", "raw_client")
    rows = out.set_aside(rows, ~rows["sector"].isin(SECTORS), "unknown_sector", "sector")
    rows = out.set_aside(rows, rows["stage"].isna(), "unknown_stage", "raw_stage")
    rows = out.set_aside(rows, rows["amount"].isna(), "no_amount", "raw_amount")
    is_closed = rows["stage"].isin({"won", "lost"})
    rows = out.set_aside(rows, rows["opened"].isna() | (is_closed & rows["closed"].isna()), "bad_date", "raw")
    rows = out.set_aside(rows, rows["closed"] < rows["opened"], "closes_before_opens", "raw")
    rows = out.set_aside(rows, rows["closed"] > pd.Timestamp(CUTOFF), "after_cutoff", "raw")
    rows = out.drop_repeats(rows, ["id", "client", "sector", "owner", "stage", "amount", "opened", "closed"])
    out.repaired = int(rows["repaired"].sum())
    out.tables["deals"] = rows[["id", "client", "sector", "owner", "stage"]].assign(
        amount=rows["amount"].astype(int),
        opened_on=day(rows["opened"]),
        closed_on=day(rows["closed"]),
        closed_year=part(rows["closed"], "year"),
        closed_month=part(rows["closed"], "month"),
    )
    return out


def clean_ledger(folder: Path) -> Cleaned:
    out = Cleaned("ledger", "project_ledger.xlsx")
    with pd.ExcelFile(folder / out.file) as book:
        # The first sheet has a title above its header, so the header is found instead of assumed.
        top = pd.read_excel(book, sheet_name="Projects", header=None)
        header = int(top.index[top[0] == "Code"][0])
        raw = pd.read_excel(book, sheet_name="Projects", header=header, dtype=object)
        raw_costs = pd.read_excel(book, sheet_name="Costs", dtype=object)
        raw_invoices = pd.read_excel(book, sheet_name="Invoices", dtype=object)
    out.read = len(raw) + len(raw_costs) + len(raw_invoices)

    code = text(raw["Code"]).str.upper().str.replace(" ", "-")
    rows = pd.DataFrame(
        {
            "id": code,
            "name": text(raw["Project"]),
            "client": clients(raw["Client"]),
            "sector": text(raw["Sector"]).str.lower(),
            "manager": text(raw["Manager"]),
            "contract": amounts(raw["Contract"]),
            "budget": amounts(raw["Budget"]),
            "started": dates(text(raw["Start"])),
            "due": dates(text(raw["Due"])),
            "finished": dates(text(raw["Finished"])),
            "raw_client": raw["Client"],
        }
    )
    rows["repaired"] = changed(raw["Code"], code) | changed(raw["Client"], rows["client"])
    for column, name in (("Start", "started"), ("Due", "due"), ("Finished", "finished")):
        rows["repaired"] |= raw[column].map(lambda v: isinstance(v, str)) & changed(text(raw[column]), day(rows[name]))
    rows = out.set_aside(rows, rows["client"].isna(), "unknown_client", "raw_client")
    rows = out.set_aside(rows, rows[["contract", "budget"]].isna().any(axis=1), "no_amount", "name")
    rows = out.set_aside(rows, rows[["started", "due"]].isna().any(axis=1), "bad_date", "name")
    rows = out.drop_repeats(rows, ["id", "name", "contract", "budget"])
    out.repaired += int(rows["repaired"].sum())
    out.tables["projects"] = rows[["id", "name", "client", "sector", "manager"]].assign(
        contract=rows["contract"].astype(int),
        budget=rows["budget"].astype(int),
        started_on=day(rows["started"]),
        due_on=day(rows["due"]),
        finished_on=day(rows["finished"]),
        finished_year=part(rows["finished"], "year"),
        finished_month=part(rows["finished"], "month"),
        on_time=(rows["finished"] <= rows["due"]).astype(int).astype(object).where(rows["finished"].notna(), None),
    )

    known = set(rows["id"])
    for sheet, table, key in ((raw_costs, "project_costs", "Line"), (raw_invoices, "project_invoices", "Invoice")):
        month = text(sheet["Month"])
        lines = pd.DataFrame(
            {
                "id": text(sheet[key]),
                "project_id": text(sheet["Project"]).str.upper(),
                "when": dates(month, MONTH_FORMATS),
                "amount": amounts(sheet["Amount"]),
                "raw_month": month,
                "raw_amount": sheet["Amount"],
            }
        )
        lines["repaired"] = ~month.str.fullmatch(r"\d{4}-\d{2}") | sheet["Amount"].map(lambda v: isinstance(v, str))
        lines = out.set_aside(lines, lines["id"] == "Subtotal", "subtotal", "raw_amount")
        content = ["id", "project_id", "when", "amount"]
        if "Category" in sheet:
            lines["raw_category"] = text(sheet["Category"])
            lines["category"] = lines["raw_category"].str.casefold().map(CATEGORIES)
            lines["repaired"] |= lines["raw_category"].str.casefold() != lines["category"]
            lines = out.set_aside(lines, lines["category"].isna(), "unknown_category", "raw_category")
            content.append("category")
        lines = out.set_aside(lines, ~lines["project_id"].isin(known), "unknown_project", "project_id")
        lines = out.set_aside(lines, lines["amount"].isna(), "no_amount", "raw_amount")
        lines = out.set_aside(lines, lines["when"].isna(), "bad_date", "raw_month")
        lines = out.set_aside(lines, lines["when"] > pd.Timestamp(CUTOFF), "after_cutoff", "raw_month")
        lines = out.drop_repeats(lines, content)
        out.repaired += int(lines["repaired"].sum())
        out.tables[table] = lines[[c for c in ("id", "project_id", "category") if c in lines]].assign(
            amount=lines["amount"].astype(int), year=lines["when"].dt.year.astype(int), month=lines["when"].dt.month.astype(int)
        )
    return out


def clean_safety(folder: Path) -> Cleaned:
    out = Cleaned("safety", "safety_log.json")
    log = json.loads((folder / out.file).read_text(encoding="utf-8"))
    raw = pd.json_normalize(log["sites"], "events", ["site"]).astype(object)
    raw_hours = pd.json_normalize(log["sites"], "hours", ["site"]).astype(object)
    out.read = len(raw) + len(raw_hours)

    rows = pd.DataFrame(
        {
            "id": text(raw["ref"]),
            "site": text(raw["site"]),
            "raw_kind": text(raw["type"]),
            "raw_when": text(raw["when"]),
            "recordable": raw["recordable"].map({True: 1, False: 0, "yes": 1, "no": 0}),
            "lost_days": pd.to_numeric(raw["lost_days"], errors="coerce"),
        }
    )
    rows["kind"] = rows["raw_kind"].str.casefold().map(KINDS)
    rows["when"] = dates(rows["raw_when"], MOMENT_FORMATS)
    rows["repaired"] = (
        (rows["raw_kind"].str.casefold() != rows["kind"])
        | raw["recordable"].map(lambda v: isinstance(v, str))
        | (rows["raw_when"] != rows["when"].dt.strftime("%Y-%m-%d %H:%M"))
    )
    rows = out.set_aside(rows, rows["when"].isna(), "bad_date", "raw_when")
    rows = out.set_aside(rows, rows["kind"].isna(), "unknown_kind", "raw_kind")
    rows = out.set_aside(
        rows,
        rows["when"] >= pd.Timestamp(datetime(CUTOFF.year, CUTOFF.month, CUTOFF.day)) + pd.Timedelta(days=1),
        "after_cutoff",
        "raw_when",
    )
    rows = out.drop_repeats(rows, ["id", "site", "kind", "when", "recordable", "lost_days"])
    out.repaired += int(rows["repaired"].sum())
    out.tables["incidents"] = rows[["id", "site", "kind"]].assign(
        happened_on=day(rows["when"]),
        year=rows["when"].dt.year.astype(int),
        month=rows["when"].dt.month.astype(int),
        weekday=rows["when"].dt.day_of_week.astype(int) + 1,
        hour=rows["when"].dt.hour.astype(int),
        recordable=rows["recordable"].astype(int),
        lost_days=rows["lost_days"].astype(int),
    )

    month = dates(text(raw_hours["month"]), MONTH_FORMATS)
    hours = amounts(raw_hours["hours"])
    out.repaired += int(raw_hours["hours"].map(lambda v: isinstance(v, str)).sum())
    out.tables["site_hours"] = pd.DataFrame(
        {
            "site": text(raw_hours["site"]),
            "year": month.dt.year.astype(int),
            "month": month.dt.month.astype(int),
            "hours": hours.astype(int),
        }
    )
    return out


def records(frame: pd.DataFrame) -> list[dict]:
    """Rows for the database. pandas keeps a whole number next to an empty cell as 5.0 and NaN; here they are 5 and None again."""

    def plain(value):
        if pd.isna(value):
            return None
        return int(value) if isinstance(value, float) else value

    return [{name: plain(value) for name, value in row.items()} for row in frame.astype(object).to_dict("records")]


def clean_all(folder: Path) -> list[Cleaned]:
    return [clean_crm(folder), clean_ledger(folder), clean_safety(folder)]
