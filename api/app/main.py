import hmac
from contextlib import asynccontextmanager
from typing import Annotated, Any

from fastapi import Depends, FastAPI, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import auth, tables
from .catalog import Area, catalog
from .db import as_utc, make_engine, migrate
from .errors import Refused
from .load import latest_run, load
from .queries import headline, indicator_rows, options
from .settings import API, CUTOFF, YEARS, Settings, read_settings

COOKIE = "kpi_session"
WEB = API.parent / "web" / "dist"


class SignIn(BaseModel):
    email: str = Field(min_length=3, max_length=120)
    password: str = Field(min_length=1, max_length=200)


def describe(area: Area) -> dict[str, Any]:
    """The part of the catalog the screens need. The SQL goes too: showing how a figure is calculated is the point."""
    return area.model_dump(exclude={"filters": {"__all__": {"options"}}, "checks": {"__all__": {"sql", "report"}}})


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or read_settings()
    engine = make_engine(settings.database_url)
    catalog()  # a broken catalog stops the app here, not in front of a visitor

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if engine.dialect.name == "sqlite":  # the live database is migrated and loaded on purpose, not by whoever visits first
            migrate(engine)
            auth.seed_people(engine)
            with engine.connect() as connection:
                empty = latest_run(connection) is None
            if empty:
                load(engine, "start")
        yield
        engine.dispose()

    app = FastAPI(title="KPI portal", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)
    app.state.engine = engine

    @app.exception_handler(Refused)
    def refused(_: Request, error: Refused):
        return JSONResponse({"code": error.code}, status_code=error.status)

    @app.exception_handler(RequestValidationError)
    def invalid(_: Request, __: RequestValidationError):
        return JSONResponse({"code": "invalid"}, status_code=422)

    def current_user(request: Request) -> dict:
        user = auth.find_user(engine, request.cookies.get(COOKIE))
        if not user:
            raise Refused(401, "signed_out")
        return user

    User = Annotated[dict, Depends(current_user)]
    Year = Annotated[int, Query(ge=YEARS[0], le=YEARS[-1])]

    def session_view(user: dict | None) -> dict[str, Any]:
        view: dict[str, Any] = {"user": user, "cutoff": CUTOFF.isoformat(), "years": YEARS, "areas": []}
        if user:
            view["areas"] = [describe(a) for id, a in catalog().items() if id in user["areas"]]
        return view

    @app.get("/api/session")
    def session(request: Request):
        return session_view(auth.find_user(engine, request.cookies.get(COOKIE)))

    @app.post("/api/sign-in")
    def sign_in(body: SignIn, request: Request, response: Response):
        address = request.client.host if request.client else ""
        if settings.behind_proxy:
            address = request.headers.get("x-real-ip", address)
        token = auth.sign_in(engine, body.email, body.password, address)
        secure = settings.behind_proxy or request.url.scheme == "https"
        response.set_cookie(COOKIE, token, max_age=int(auth.SESSION.total_seconds()), httponly=True, samesite="lax", secure=secure)
        return session_view(auth.find_user(engine, token))

    @app.post("/api/sign-out")
    def sign_out(request: Request, response: Response):
        auth.sign_out(engine, request.cookies.get(COOKIE))
        response.delete_cookie(COOKIE)
        return session_view(None)

    @app.get("/api/overview")
    def overview(user: User, year: Year = YEARS[-1]):
        with engine.connect() as connection:
            headlines = [
                {
                    "area": area.id,
                    "id": i.id,
                    **headline(connection, i, year, {}),
                    "trend": indicator_rows(connection, area.indicator(i.trend), year, {}),
                }
                for id, area in catalog().items()
                if id in user["areas"]
                for i in area.indicators
                if i.headline
            ]
            return {"year": year, "headlines": headlines, "run": run_view(connection, user)}

    @app.get("/api/areas/{id}")
    def area(id: str, user: User, request: Request, year: Year = YEARS[-1]):
        area = catalog().get(id)
        if not area:
            raise Refused(404, "not_found")
        if id not in user["areas"]:
            raise Refused(403, "not_your_area")
        filters = {name: request.query_params[name] for name in area.filters if request.query_params.get(name)}
        with engine.connect() as connection:
            choices = options(connection, area)
            if any(value not in choices[name] for name, value in filters.items()):
                raise Refused(422, "invalid")
            return {
                "year": year,
                "filters": filters,
                "options": choices,
                "data": {i.id: indicator_rows(connection, i, year, filters) for i in area.indicators},
                "headlines": {i.id: headline(connection, i, year, filters) for i in area.indicators if i.headline},
            }

    def run_view(connection, user: dict) -> dict[str, Any] | None:
        """The last run, with only the sources and checks of the person's areas."""
        last = latest_run(connection)
        if not last:
            return None
        mine = [a for id, a in catalog().items() if id in user["areas"]]
        found = {}
        for name in ("run_sources", "run_issues", "run_checks"):
            table = tables.metadata.tables[name]
            rows = connection.execute(select(table).where(table.c.run_id == last["id"]).order_by(*table.primary_key.columns)).mappings()
            found[name] = [{k: v for k, v in row.items() if k != "run_id"} for row in rows]
        results = {c["check_id"]: c for c in found["run_checks"]}
        return {
            "trigger": last["trigger"],
            "finished_at": as_utc(last["finished_at"]).isoformat(),
            "sources": [{**s, "area": a.id} for a in mine for s in found["run_sources"] if s["source"] == a.source],
            "issues": [i for a in mine for i in found["run_issues"] if i["source"] == a.source],
            "checks": [{**results[c.id], "area": a.id} for a in mine for c in a.checks if c.id in results],
        }

    @app.get("/api/runs/latest")
    def latest(user: User):
        with engine.connect() as connection:
            return run_view(connection, user)

    @app.post("/api/runs")
    def run_now(user: User):
        if not user["can_run"]:
            raise Refused(403, "cannot_run")
        load(engine, "person")
        return latest(user)

    @app.get("/api/jobs/load")
    def scheduled(request: Request):
        """Called by the scheduler. Without a secret in the settings the door stays closed."""
        given = request.headers.get("authorization", "")
        if not settings.cron_secret or not hmac.compare_digest(given.encode(), f"Bearer {settings.cron_secret}".encode()):
            raise Refused(401, "signed_out")
        return {"run": load(engine, "schedule")}

    @app.api_route("/api/{path:path}", methods=["GET", "POST"], include_in_schema=False)
    def missing(path: str):
        raise Refused(404, "not_found")

    if WEB.is_dir():
        app.mount("/assets", StaticFiles(directory=WEB / "assets"), name="assets")

        @app.get("/{path:path}", include_in_schema=False)
        def page(path: str):
            """A real file if there is one, and the app for every other address."""
            file = (WEB / path).resolve()
            return FileResponse(file if path and file.is_relative_to(WEB) and file.is_file() else WEB / "index.html")

    return app
