"""Everything that changes between a laptop and the live site."""

import os
from dataclasses import dataclass
from datetime import date
from pathlib import Path

API = Path(__file__).resolve().parent.parent
SOURCES = API / "sources"
CATALOG = API / "catalog"

# The sample data ends here. The portal never uses today's date for a figure.
CUTOFF = date(2026, 11, 30)
YEARS = (2025, 2026)


@dataclass(frozen=True)
class Settings:
    database_url: str
    cron_secret: str | None
    behind_proxy: bool


def read_settings() -> Settings:
    url = os.environ.get("DATABASE_URL") or f"sqlite:///{(API / '.data' / 'portal.db').as_posix()}"
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            url = "postgresql+psycopg://" + url.removeprefix(prefix)
    return Settings(database_url=url, cron_secret=os.environ.get("CRON_SECRET") or None, behind_proxy=bool(os.environ.get("VERCEL")))
