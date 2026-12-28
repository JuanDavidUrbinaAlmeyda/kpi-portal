"""One run: read the exports, clean them, replace the business tables and compare the figures with each source's own report.

python -m app.load
"""

import csv
from datetime import timedelta
from pathlib import Path
from uuid import uuid4

from sqlalchemy import Connection, Engine, delete, insert, select, text

from . import tables as t
from .catalog import Check, catalog
from .db import as_utc, make_engine, migrate, now
from .settings import CUTOFF, SOURCES, YEARS, read_settings

KEEP_RUNS = 20
REST = timedelta(seconds=10)
BUSINESS = [t.project_costs, t.project_invoices, t.projects, t.deals, t.incidents, t.site_hours, t.calendar]


def latest_run(connection: Connection):
    return connection.execute(select(t.runs).order_by(t.runs.c.finished_at.desc()).limit(1)).mappings().first()


def compare(connection: Connection, check: Check, folder: Path) -> dict:
    """Matches the report with the portal record by record, so a difference comes with its cause."""
    with (folder / "reports" / check.report).open(encoding="utf-8", newline="") as f:
        report = {row[0]: float(row[1]) for row in list(csv.reader(f))[1:]}
    ours = {row["id"]: row for row in connection.execute(text(check.sql)).mappings()}
    portal = {id: float(row["value"]) for id, row in ours.items() if row["value"] is not None}
    records = [
        {"id": id, "report": report.get(id), "portal": portal.get(id), "note": ours[id]["note"] if id in ours else None}
        for id in sorted(report.keys() | portal.keys())
        if report.get(id) != portal.get(id)
    ]
    return {"check_id": check.id, "report_value": sum(report.values()), "portal_value": sum(portal.values()), "records": records}


def load(engine: Engine, trigger: str, folder: Path = SOURCES) -> str:
    """Everything happens in one transaction: if a source can't be read, the last good figures stay."""
    from .sources import clean_all, records  # pandas is only needed here, so the API starts without it

    with engine.begin() as connection:
        if engine.dialect.name == "postgresql":
            connection.execute(text("SELECT pg_advisory_xact_lock(4102)"))
        else:
            connection.execute(text("DELETE FROM calendar WHERE year = 0"))  # takes SQLite's write lock before reading
        last = latest_run(connection)
        if last and now() - as_utc(last["finished_at"]) < REST:
            return last["id"]

        started = now()
        cleaned = clean_all(folder)
        for table in BUSINESS:
            connection.execute(delete(table))
        months = [{"year": y, "month": m} for y in YEARS for m in range(1, 13) if (y, m) <= (CUTOFF.year, CUTOFF.month)]
        connection.execute(insert(t.calendar), months)
        for source in cleaned:
            for name, frame in source.tables.items():
                connection.execute(insert(t.metadata.tables[name]), records(frame))

        id = uuid4().hex
        checks = [compare(connection, c, folder) for area in catalog().values() for c in area.checks]
        connection.execute(insert(t.runs).values(id=id, trigger=trigger, started_at=started, finished_at=now()))
        for s in cleaned:
            connection.execute(
                insert(t.run_sources).values(
                    run_id=id,
                    source=s.source,
                    file=s.file,
                    rows_read=s.read,
                    rows_repeated=s.repeated,
                    rows_repaired=s.repaired,
                    rows_set_aside=len(s.issues),
                    rows_loaded=s.loaded,
                )
            )
            if s.issues:
                connection.execute(
                    insert(t.run_issues), [{"run_id": id, "source": s.source, "position": n, **i} for n, i in enumerate(s.issues)]
                )
        connection.execute(insert(t.run_checks), [{"run_id": id, **c} for c in checks])
        old = connection.scalars(select(t.runs.c.id).order_by(t.runs.c.finished_at.desc()).offset(KEEP_RUNS)).all()
        if old:
            connection.execute(delete(t.runs).where(t.runs.c.id.in_(old)))
    return id


if __name__ == "__main__":
    engine = make_engine(read_settings().database_url)
    migrate(engine)
    print("Run", load(engine, "schedule"))
