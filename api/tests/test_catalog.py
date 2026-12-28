import shutil

import pytest
from pydantic import ValidationError

from app.catalog import read_catalog
from app.settings import CATALOG


@pytest.mark.parametrize(
    ("before", "after", "message"),
    [
        ("trend: won_by_month", "trend: gone", "doesn't exist"),
        ("closed_year = :year {{sector}} {{owner}}", "closed_year = :year {{sector}}", "the SQL uses the filters"),
        ("id: win_rate\n", "id: won_value\n", "same id"),
        ("better: up", "beter: up", "Extra inputs"),
        ("target: {2025: 0.45, 2026: 0.45}", "target: {2025: 0.45}", "a target for each year"),
        ("name: {en: Win rate, es: Tasa de cierre}", "name: {en: Win rate}", "es"),
    ],
)
def test_a_broken_entry_stops_the_app(tmp_path, before, after, message):
    shutil.copytree(CATALOG, tmp_path / "catalog")
    file = tmp_path / "catalog" / "sales.yaml"
    text = file.read_text(encoding="utf-8")
    assert before in text
    file.write_text(text.replace(before, after, 1), encoding="utf-8")
    with pytest.raises(ValidationError, match=message):
        read_catalog(tmp_path / "catalog")
