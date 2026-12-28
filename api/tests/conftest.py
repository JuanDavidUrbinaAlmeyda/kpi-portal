"""The tests run on SQLite. With TEST_DATABASE_URL they run on that PostgreSQL database instead, and they empty it first."""

import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import text

from app import load as loading
from app.auth import DEMO_PASSWORD
from app.db import make_engine, migrate
from app.main import create_app
from app.settings import Settings

POSTGRES = os.environ.get("TEST_DATABASE_URL")


def fresh_url(folder) -> str:
    if not POSTGRES:
        return f"sqlite:///{(folder / 'test.db').as_posix()}"
    engine = make_engine(POSTGRES)
    with engine.begin() as connection:
        connection.execute(text("DROP SCHEMA public CASCADE"))
        connection.execute(text("CREATE SCHEMA public"))
    engine.dispose()
    return POSTGRES


@pytest.fixture
def engine(tmp_path):
    engine = make_engine(fresh_url(tmp_path))
    migrate(engine)
    yield engine
    engine.dispose()


@pytest.fixture(scope="module")
def app(tmp_path_factory):
    """The whole API with the sample data loaded."""
    from app.auth import seed_people

    app = create_app(Settings(database_url=fresh_url(tmp_path_factory.mktemp("db")), cron_secret="a-secret", behind_proxy=False))
    migrate(app.state.engine)
    seed_people(app.state.engine)
    loading.load(app.state.engine, "start")
    yield app
    app.state.engine.dispose()


@pytest.fixture
def visit(app):
    """visit("grace") gives a browser where Grace is signed in. visit() gives one where nobody is."""

    def open_browser(name: str | None = None) -> TestClient:
        client = TestClient(app, client=(name or "nobody", 1))
        if name:
            answer = client.post("/api/sign-in", json={"email": f"{name}@northvale.example", "password": DEMO_PASSWORD})
            assert answer.status_code == 200
        return client

    return open_browser
