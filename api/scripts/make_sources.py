"""Draws the three sample sources and the reports they are checked against.

    python scripts/make_sources.py

Everything is invented and the seed is fixed, so running it again gives the same data. The figures are drawn clean first and
then written the way real exports look: repeated rows, mixed dates, names spelled in several ways and rows nobody can use.
"""

import csv
import json
import random
from datetime import date, datetime, timedelta
from pathlib import Path

from openpyxl import Workbook

OUT = Path(__file__).resolve().parent.parent / "sources"
CUTOFF = date(2026, 11, 30)
MONTHS = [(y, m) for y in (2025, 2026) for m in range(1, 13) if date(y, m, 1) <= CUTOFF]

CLIENTS = {
    "Alder & Finch Foods": "food",
    "Halden Dairy": "food",
    "Brightwater Clinics": "health",
    "Juniper Dental Group": "health",
    "Corvane Logistics": "logistics",
    "Kestrel Freight": "logistics",
    "Greywick Storage": "logistics",
    "Dunmoor Energy": "energy",
    "Ironleaf Power": "energy",
    "Eastmere Schools": "education",
    "Larkfield College": "education",
}
SPELLINGS = {
    "Alder & Finch Foods": ["ALDER & FINCH FOODS", "Alder and Finch Foods", "Alder & Finch Foods Inc."],
    "Brightwater Clinics": ["Brightwater clinics", "Brightwater  Clinics, LLC"],
    "Kestrel Freight": ["Kestrel Freight Ltd", " KESTREL FREIGHT"],
    "Dunmoor Energy": ["Dunmoor energy ", "Dunmoor Energy Inc"],
}
SELLERS = {"Lucia Ferrer": 5, "Theo Lindgren": 4, "Amara Nwosu": 5, "Jonas Pike": 3}
MANAGERS = ["Ben Whitaker", "Ines Duarte", "Colin Marsh"]
SITES = {"Northgate": 14200, "Harbor Yard": 11800, "Mill Road": 9600, "Easton": 8100, "Westfield": 6900}

rng = random.Random(4102)


def between(a: date, b: date) -> date:
    return a + timedelta(days=rng.randrange(max(1, (b - a).days)))


def messy_date(d: date) -> str:
    return rng.choices([d.isoformat(), d.strftime("%m/%d/%Y"), f"{d.day} {d.strftime('%b %Y')}"], [6, 3, 2])[0]


def messy_client(name: str) -> str:
    return rng.choice(SPELLINGS[name]) if name in SPELLINGS and rng.random() < 0.35 else name


def messy_amount(n: int) -> str:
    return rng.choices([str(n), f"${n:,}", f"{n:,}.00"], [6, 3, 2])[0]


def write_csv(path: Path, header: list[str], rows: list[list]) -> None:
    with path.open("w", encoding="utf-8", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(header)
        out.writerows(rows)


# --- CRM: one row per deal ---------------------------------------------------------------------------------------------------


def make_crm() -> None:
    deals = []
    for n in range(1, 291):
        client = rng.choice(list(CLIENTS))
        opened = between(date(2024, 11, 1), date(2026, 11, 20))
        closed = opened + timedelta(days=rng.randrange(24, 150))
        amount = round(rng.lognormvariate(11.35, 0.62) / 500) * 500
        if CLIENTS[client] in ("energy", "logistics"):
            amount = round(amount * 1.35 / 500) * 500
        seller = rng.choices(list(SELLERS), list(SELLERS.values()))[0]
        if closed > CUTOFF:
            stage, closed = rng.choices(["lead", "proposal", "negotiation"], [5, 4, 3])[0], None
        elif closed.year == 2024:
            continue
        else:
            chance = {"Lucia Ferrer": 0.56, "Theo Lindgren": 0.41, "Amara Nwosu": 0.52, "Jonas Pike": 0.36}[seller]
            stage = "won" if rng.random() < chance else "lost"
        deals.append(
            {
                "id": f"D-{1000 + n}",
                "client": client,
                "seller": seller,
                "stage": stage,
                "amount": amount,
                "opened": opened,
                "closed": closed,
            }
        )

    words = {
        "lead": ["Lead"],
        "proposal": ["Proposal", "Proposal sent"],
        "negotiation": ["Negotiation", "In negotiation"],
        "won": ["Won", "Closed won", "WON"],
        "lost": ["Lost", "Closed lost"],
    }

    def row(d: dict) -> list:
        return [
            d["id"],
            messy_client(d["client"]),
            CLIENTS[d["client"]].capitalize(),
            d["seller"],
            rng.choice(words[d["stage"]]),
            messy_amount(d["amount"]),
            messy_date(d["opened"]),
            messy_date(d["closed"]) if d["closed"] else "",
        ]

    rows = [row(d) for d in deals]
    for d in rng.sample(deals, 9):  # exported twice
        rows.insert(rng.randrange(len(rows)), row(d))
    rows += [
        ["D-1901", "Halden Dairy", "Food", "Jonas Pike", "Closed won", "", "2026-02-11", "2026-04-02"],
        ["D-1902", "Corvane Logistics", "Logistics", "Theo Lindgren", "Paused", "84,000.00", "2026-03-19", ""],
        ["D-1903", "Eastmere Schools", "Education", "Amara Nwosu", "Won", "$61,500", "2026-07-08", "2026-05-30"],
        ["D-1904", "Ironleaf Power", "Energy", "Lucia Ferrer", "Lost", "47500", "2025-09-02", "31/02/2026"],
        ["", "Greywick Storage", "Logistics", "Jonas Pike", "Lead", "$22,000", "10/14/2026", ""],
    ]
    write_csv(OUT / "crm_export.csv", ["Deal", "Client", "Sector", "Owner", "Stage", "Amount", "Opened", "Closed"], rows)

    # The CRM's own report. Somebody widened its filter, so two deals that are still being negotiated count as won.
    won = [d for d in deals if d["stage"] == "won" and d["closed"].year == 2026]
    early = sorted((d for d in deals if d["stage"] == "negotiation"), key=lambda d: -d["amount"])[1:3]
    write_csv(OUT / "reports" / "crm_won_2026.csv", ["Deal", "Amount"], sorted([d["id"], d["amount"]] for d in won + early))


# --- Ledger: a workbook with projects, costs and invoices ----------------------------------------------------------------------

PLACES = [
    "cold room",
    "roof repair",
    "lighting refit",
    "pump station",
    "loading dock",
    "boiler swap",
    "access ramps",
    "panel upgrade",
    "workshop fit-out",
]
CATEGORIES = {"labor": 0.44, "materials": 0.31, "subcontract": 0.17, "equipment": 0.08}
CATEGORY_WORDS = {
    "labor": ["Labor", "Labour", "labor"],
    "materials": ["Materials", "Material"],
    "subcontract": ["Subcontract", "Sub-contract"],
    "equipment": ["Equipment", "Equipment hire"],
}


def make_ledger() -> None:
    clients = list(CLIENTS)
    projects, costs, invoices = [], [], []
    for n in range(24):
        client = clients[(n * 5) % len(clients)]
        started = date(2025, 1, 6) + timedelta(days=n * 26 + rng.randrange(12))
        length = rng.randrange(120, 250)
        due = started + timedelta(days=length)
        late = rng.choice([-9, -4, 0, 0, 0, -2, 12, 26]) if n not in (15, 18) else 45
        finished = due + timedelta(days=late)
        contract = round(rng.uniform(190, 640)) * 1000
        budget = round(contract * rng.uniform(0.74, 0.79) / 1000) * 1000
        overrun = {15: 1.31, 18: 1.22, 20: 1.12}.get(n, rng.uniform(0.92, 1.03))
        code = f"P-{201 + n}"
        projects.append(
            {
                "id": code,
                "name": f"{client.split(' ')[0]} {PLACES[(n * 4) % len(PLACES)]}",
                "client": client,
                "manager": MANAGERS[n % 3],
                "contract": contract,
                "budget": budget,
                "started": started,
                "due": due,
                "finished": finished if finished <= CUTOFF else None,
            }
        )
        active = [(y, m) for y, m in MONTHS if (started.year, started.month) <= (y, m) <= (finished.year, finished.month)]
        whole = (finished.year - started.year) * 12 + finished.month - started.month + 1
        weights = [1 + 1.4 * min(i, whole - 1 - i) for i in range(whole)]
        for i, (y, m) in enumerate(active):
            share = weights[i] / sum(weights)
            invoices.append([code, y, m, round(contract * share / 100) * 100])
            for category, part in CATEGORIES.items():
                costs.append([code, y, m, category, round(budget * overrun * share * part * rng.uniform(0.86, 1.14) / 10) * 10])

    book = Workbook()
    sheet = book.active
    sheet.title = "Projects"
    sheet.append(["Northvale Services, project ledger"])
    sheet.append([f"Exported {CUTOFF:%B %d, %Y}"])
    sheet.append([])
    sheet.append(["Code", "Project", "Client", "Sector", "Manager", "Contract", "Budget", "Start", "Due", "Finished"])
    for p in projects:
        when = [p["started"], p["due"], p["finished"]]
        sheet.append(
            [
                p["id"] if rng.random() > 0.2 else p["id"].lower().replace("-", " "),
                p["name"],
                messy_client(p["client"]),
                CLIENTS[p["client"]],
                p["manager"],
                p["contract"],
                p["budget"],
                *[d if d is None or rng.random() > 0.25 else messy_date(d) for d in when],
            ]
        )

    sheet = book.create_sheet("Costs")
    sheet.append(["Line", "Project", "Month", "Category", "Amount"])
    lines = [[f"C-{i:04d}", code, f"{y}-{m:02d}", category, amount] for i, (code, y, m, category, amount) in enumerate(costs, 1)]
    repeated = {line[0] for line in rng.sample(lines, 11)}
    for i, (line, code, month, category, amount) in enumerate(lines):
        row = [
            line,
            code,
            month if rng.random() > 0.25 else f"{month[5:]}/{month[:4]}",
            rng.choice(CATEGORY_WORDS[category]),
            amount if rng.random() > 0.2 else f"{amount:,}",
        ]
        sheet.append(row)
        if line in repeated:
            sheet.append(row)
        if i % 97 == 96:
            sheet.append(["Subtotal", None, None, None, sum(x[4] for x in lines[i - 96 : i + 1])])
    sheet.append(["C-9001", "P-299", "2026-06", "Materials", 4380])
    sheet.append(["C-9002", "P-214", "2026-08", "Labor", "pending"])
    sheet.append(["C-9003", "P-219", "2026-10", "Catering", 910])

    sheet = book.create_sheet("Invoices")
    sheet.append(["Invoice", "Project", "Month", "Amount"])
    for i, (code, y, m, amount) in enumerate(invoices, 1):
        sheet.append([f"F-{i:04d}", code, f"{y}-{m:02d}", amount])
    sheet.append(["F-9001", "P-222", "2027-03", 18500])
    fixed = datetime(2026, 12, 1)
    book.properties.created = book.properties.modified = fixed
    book.properties.creator = "Northvale Services"
    book.save(OUT / "project_ledger.xlsx")

    for name, records in (("ledger_cost_2026", costs), ("ledger_invoiced_2026", invoices)):
        totals: dict[str, int] = {}
        for record in records:
            if record[1] == 2026:
                totals[record[0]] = totals.get(record[0], 0) + record[-1]
        write_csv(OUT / "reports" / f"{name}.csv", ["Project", "Amount"], sorted([k, v] for k, v in totals.items()))


# --- Safety log: nested JSON, one block per site --------------------------------------------------------------------------------

KINDS = {
    "cut": (["Cut", "Laceration"], 9),
    "strain": (["Strain", "Sprain"], 8),
    "fall": (["Slip or fall", "Fall"], 6),
    "vehicle": (["Vehicle"], 4),
    "electrical": (["Electrical", "Electric shock"], 2),
}
# Afternoons are worse, and Fridays more so.
HOURS = {7: 3, 8: 5, 9: 6, 10: 6, 11: 5, 12: 3, 13: 5, 14: 9, 15: 11, 16: 10, 17: 5, 18: 2, 20: 1, 22: 1}


def make_safety() -> None:
    sites = {site: {"site": site, "hours": [], "events": []} for site in SITES}
    hours, lost = {}, []
    for site, base in SITES.items():
        for y, m in MONTHS:
            n = round(base * rng.uniform(0.9, 1.1) * (1.05 if y == 2026 else 1) / 10) * 10
            sites[site]["hours"].append({"month": f"{y}-{m:02d}", "hours": n if rng.random() > 0.15 else f"{n:,}"})
            if y == 2026:
                hours[site] = hours.get(site, 0) + n
    events = []
    for n in range(1, 172):
        site = rng.choices(list(SITES), [30, 27, 18, 12, 9])[0]
        day = between(date(2025, 1, 2), CUTOFF)
        while day.weekday() == 6 or (day.weekday() == 5 and rng.random() < 0.6) or (day.weekday() < 4 and rng.random() < 0.18):
            day = between(date(2025, 1, 2), CUTOFF)
        kind = rng.choices(list(KINDS), [k[1] for k in KINDS.values()])[0]
        moment = datetime(day.year, day.month, day.day, rng.choices(list(HOURS), list(HOURS.values()))[0], rng.randrange(0, 60, 5))
        recordable = rng.random() < (0.17 if day.year == 2025 else 0.11)
        days = rng.choice([0, 1, 2, 3, 5, 8]) if recordable else 0
        if recordable and site == "Harbor Yard" and day.year == 2026:
            days += 7
        ref = f"INC-{n:04d}"
        when = moment.strftime("%Y-%m-%d %H:%M") if rng.random() > 0.3 else moment.strftime("%m/%d/%Y %I:%M %p")
        event = {
            "ref": ref,
            "when": when,
            "type": rng.choice(KINDS[kind][0]),
            "recordable": recordable if rng.random() > 0.3 else ("yes" if recordable else "no"),
            "lost_days": days,
        }
        events.append((site, event))
        if days and day.year == 2026:
            lost.append([ref, days])
    for site, event in sorted(events, key=lambda e: e[1]["ref"]):
        sites[site]["events"].append(event)
    for site, event in rng.sample(events, 6):  # sent twice by the tablet
        sites[site]["events"].append(dict(event))
    sites["Easton"]["events"].append({"ref": "INC-0901", "when": "last Tuesday", "type": "Cut", "recordable": "no", "lost_days": 0})
    sites["Mill Road"]["events"].append(
        {"ref": "INC-0902", "when": "2026-09-17 10:20", "type": "Other", "recordable": "no", "lost_days": 0}
    )
    log = {"exported": "2026-12-01", "sites": list(sites.values())}
    (OUT / "safety_log.json").write_text(json.dumps(log, indent=1) + "\n", encoding="utf-8", newline="\n")
    write_csv(OUT / "reports" / "safety_lost_days_2026.csv", ["Incident", "Days"], sorted(lost))
    write_csv(OUT / "reports" / "safety_hours_2026.csv", ["Site", "Hours"], sorted([k, v] for k, v in hours.items()))


if __name__ == "__main__":
    (OUT / "reports").mkdir(parents=True, exist_ok=True)
    make_crm()
    make_ledger()
    make_safety()
    print(f"Sources written to {OUT}")
