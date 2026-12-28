"""The database. Business tables are rebuilt on every load; people and sessions are not touched by it."""

from sqlalchemy import JSON, Boolean, Column, Date, DateTime, Float, ForeignKey, Index, Integer, MetaData, String, Table, Text

metadata = MetaData(
    naming_convention={"ix": "ix_%(table_name)s_%(column_0_name)s", "fk": "fk_%(table_name)s_%(column_0_name)s", "pk": "pk_%(table_name)s"}
)

calendar = Table("calendar", metadata, Column("year", Integer, primary_key=True), Column("month", Integer, primary_key=True))

deals = Table(
    "deals",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("client", String(80), nullable=False),
    Column("sector", String(20), nullable=False),
    Column("owner", String(80), nullable=False),
    Column("stage", String(20), nullable=False),
    Column("amount", Integer, nullable=False),
    Column("opened_on", Date, nullable=False),
    Column("closed_on", Date),
    Column("closed_year", Integer),
    Column("closed_month", Integer),
)

projects = Table(
    "projects",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("name", String(120), nullable=False),
    Column("client", String(80), nullable=False),
    Column("sector", String(20), nullable=False),
    Column("manager", String(80), nullable=False),
    Column("contract", Integer, nullable=False),
    Column("budget", Integer, nullable=False),
    Column("started_on", Date, nullable=False),
    Column("due_on", Date, nullable=False),
    Column("finished_on", Date),
    Column("finished_year", Integer),
    Column("finished_month", Integer),
    Column("on_time", Integer),
)

project_costs = Table(
    "project_costs",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("project_id", String(20), ForeignKey("projects.id"), nullable=False, index=True),
    Column("year", Integer, nullable=False),
    Column("month", Integer, nullable=False),
    Column("category", String(20), nullable=False),
    Column("amount", Integer, nullable=False),
)

project_invoices = Table(
    "project_invoices",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("project_id", String(20), ForeignKey("projects.id"), nullable=False, index=True),
    Column("year", Integer, nullable=False),
    Column("month", Integer, nullable=False),
    Column("amount", Integer, nullable=False),
)

incidents = Table(
    "incidents",
    metadata,
    Column("id", String(20), primary_key=True),
    Column("site", String(40), nullable=False),
    Column("kind", String(20), nullable=False),
    Column("happened_on", Date, nullable=False),
    Column("year", Integer, nullable=False),
    Column("month", Integer, nullable=False),
    Column("weekday", Integer, nullable=False),  # 1 is Monday
    Column("hour", Integer, nullable=False),
    Column("recordable", Integer, nullable=False),
    Column("lost_days", Integer, nullable=False),
)

site_hours = Table(
    "site_hours",
    metadata,
    Column("site", String(40), primary_key=True),
    Column("year", Integer, primary_key=True),
    Column("month", Integer, primary_key=True),
    Column("hours", Integer, nullable=False),
)

runs = Table(
    "runs",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("trigger", String(20), nullable=False),  # start, schedule or person
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("finished_at", DateTime(timezone=True), nullable=False, index=True),
)

run_sources = Table(
    "run_sources",
    metadata,
    Column("run_id", ForeignKey("runs.id", ondelete="CASCADE"), primary_key=True),
    Column("source", String(20), primary_key=True),
    Column("file", String(80), nullable=False),
    Column("rows_read", Integer, nullable=False),
    Column("rows_repeated", Integer, nullable=False),
    Column("rows_repaired", Integer, nullable=False),
    Column("rows_set_aside", Integer, nullable=False),
    Column("rows_loaded", Integer, nullable=False),
)

run_issues = Table(
    "run_issues",
    metadata,
    Column("run_id", ForeignKey("runs.id", ondelete="CASCADE"), primary_key=True),
    Column("source", String(20), primary_key=True),
    Column("position", Integer, primary_key=True),
    Column("ref", String(40), nullable=False),
    Column("reason", String(40), nullable=False),
    Column("detail", Text, nullable=False),
)

run_checks = Table(
    "run_checks",
    metadata,
    Column("run_id", ForeignKey("runs.id", ondelete="CASCADE"), primary_key=True),
    Column("check_id", String(40), primary_key=True),
    Column("report_value", Float, nullable=False),
    Column("portal_value", Float, nullable=False),
    Column("records", JSON, nullable=False),  # only the ones that differ
)

users = Table(
    "users",
    metadata,
    Column("id", String(32), primary_key=True),
    Column("email", String(120), nullable=False, unique=True),
    Column("name", String(80), nullable=False),
    Column("job", String(40), nullable=False),
    Column("areas", JSON, nullable=False),
    Column("can_run", Boolean, nullable=False),
    Column("password_hash", String(200), nullable=False),
)

sessions = Table(
    "sessions",
    metadata,
    Column("token_hash", String(64), primary_key=True),
    Column("user_id", ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False, index=True),
)

sign_in_failures = Table(
    "sign_in_failures",
    metadata,
    Column("id", Integer, primary_key=True),
    Column("key", String(200), nullable=False, index=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
)

Index("ix_deals_closed", deals.c.closed_year, deals.c.closed_month)
