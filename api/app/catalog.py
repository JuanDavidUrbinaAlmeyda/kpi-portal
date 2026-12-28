"""The catalog: what every indicator means, how it is calculated and what it returns. The YAML files are the only source.

SQL uses :year and one placeholder per filter. {{sector}} becomes " AND sector = :sector" when that filter is on and nothing when
it is off. {{sector: d.sector}} does the same with another column name.
"""

import re
from functools import cache
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, model_validator

from .settings import CATALOG, YEARS

PLACEHOLDER = re.compile(r"\{\{\s*(\w+)\s*(?::\s*([\w.]+)\s*)?\}\}")


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


class Words(Strict):
    en: str
    es: str


class Filter(Strict):
    label: Words
    options: str
    words: str | None = None  # the list of translations its values use


class Output(Strict):
    name: str
    type: Literal["text", "number", "money", "percent", "decimal", "month"]
    label: Words
    words: str | None = None


class Indicator(Strict):
    id: str
    name: Words
    definition: Words
    owner: str
    unit: Literal["number", "money", "percent", "decimal"]
    headline: bool = False
    better: Literal["up", "down"] | None = None
    target: dict[int, float] = {}
    additive: bool = False  # a sum: its target grows with the year and only applies to the whole company
    trend: str | None = None
    filters: list[str] = []
    sql: str
    output: list[Output]

    @model_validator(mode="after")
    def headline_is_complete(self):
        if self.headline and not (self.better and self.trend and set(self.target) == set(YEARS)):
            raise ValueError(f"{self.id}: a headline needs better, trend and a target for each year")
        return self


class Check(Strict):
    id: str
    name: Words
    report_name: Words
    report: str
    unit: Literal["number", "money"]
    note_words: str | None = None
    sql: str


class Area(Strict):
    id: str
    name: Words
    source: str
    filters: dict[str, Filter]
    indicators: list[Indicator]
    checks: list[Check]

    @model_validator(mode="after")
    def everything_fits(self):
        ids = [i.id for i in self.indicators]
        if len(ids) != len(set(ids)):
            raise ValueError(f"{self.id}: two indicators have the same id")
        for i in self.indicators:
            used = {name for name, _ in PLACEHOLDER.findall(i.sql)}
            if unknown := set(i.filters) - set(self.filters):
                raise ValueError(f"{i.id}: unknown filters {sorted(unknown)}")
            if used != set(i.filters):
                raise ValueError(f"{i.id}: the SQL uses the filters {sorted(used)} but the entry lists {sorted(i.filters)}")
            if i.trend and i.trend not in ids:
                raise ValueError(f"{i.id}: its trend {i.trend} doesn't exist")
        return self

    def indicator(self, id: str) -> Indicator:
        return next(i for i in self.indicators if i.id == id)


def read_catalog(folder: Path = CATALOG) -> dict[str, Area]:
    areas = {}
    for name in ("sales", "projects", "safety"):
        areas[name] = Area.model_validate(yaml.safe_load((folder / f"{name}.yaml").read_text(encoding="utf-8")))
    return areas


@cache
def catalog() -> dict[str, Area]:
    return read_catalog()
