"""Runs the catalog's SQL. Values always travel as parameters; only the catalog decides columns and tables."""

from decimal import Decimal
from typing import Any

from sqlalchemy import Connection, text

from .catalog import PLACEHOLDER, Area, Indicator
from .settings import CUTOFF

Rows = list[dict[str, Any]]


def run(connection: Connection, sql: str, year: int, filters: dict[str, str]) -> Rows:
    def fill(match) -> str:
        name, column = match.groups()
        return f"AND {column or name} = :{name}" if name in filters else ""

    ready = PLACEHOLDER.sub(fill, sql)
    values = {k: v for k, v in {"year": year, **filters}.items() if f":{k}" in ready}
    rows = connection.execute(text(ready), values).mappings()
    return [{k: float(v) if isinstance(v, Decimal) else v for k, v in row.items()} for row in rows]


def indicator_rows(connection: Connection, indicator: Indicator, year: int, filters: dict[str, str]) -> Rows:
    return run(connection, indicator.sql, year, {k: v for k, v in filters.items() if k in indicator.filters})


def options(connection: Connection, area: Area) -> dict[str, list[str]]:
    return {name: [row["value"] for row in run(connection, f.options, 0, {})] for name, f in area.filters.items()}


def target_for(indicator: Indicator, year: int, filters: dict[str, str]) -> float | None:
    """A yearly sum is compared with the part of the year that has passed. It says nothing about one sector or one site."""
    target = indicator.target.get(year)
    if target is None or not indicator.additive:
        return target
    if filters:
        return None
    return target * CUTOFF.month / 12 if year == CUTOFF.year else target


def on_target(indicator: Indicator, value: float | None, target: float | None) -> bool | None:
    if value is None or target is None:
        return None
    return value >= target if indicator.better == "up" else value <= target


def headline(connection: Connection, indicator: Indicator, year: int, filters: dict[str, str]) -> dict[str, Any]:
    value = indicator_rows(connection, indicator, year, filters)[0]["value"]
    target = target_for(indicator, year, filters)
    return {"value": value, "target": target, "on_target": on_target(indicator, value, target)}
