# A KPI portal where every figure leads back to its source

A small demo of data work from end to end. Three messy exports go in, Python cleans them, a catalog says how each indicator is calculated, and a portal shows the results next to their targets. When a figure doesn't match the report it came from, the portal says so and shows which records cause it.

![The overview: sales against target, and a list of what needs a look](docs/overview.png)

| Every figure explains itself | Every figure is checked |
| --- | --- |
| ![A drawer with the definition, the query and the data behind an indicator](docs/source.png) | ![The checks page in Spanish and dark mode, with one figure that doesn't match](docs/checks.png) |

## The problem

A company keeps its figures in several systems. Someone exports them every month, fixes them by hand and builds a report. Two reports then show different numbers for the same thing, and nobody can say which one is right.

## What to try

1. Sign in as Grace, the general manager. The overview lists what needs a look.
2. Open Gross margin, which is off target, and click a sector to filter the page.
3. Press the Σ on any card to see its definition, query, source and data.
4. Open Checks. Sales won differs from the CRM report by $275,500, and two records explain it.
5. Sign in as Omar, the safety lead, who only gets the Safety area.

The portal is in English and Spanish, with a light and a dark mode.

## How it works

```
CRM export (CSV)       ─┐
Project ledger (Excel) ─┼─▶  pandas  ──▶  database  ──▶  FastAPI  ──▶  React + ECharts
Safety log (JSON)      ─┘    clean        clean rows     catalog
                               │                            ▲
                               └── rows set aside,          │
                                   with a reason       api/catalog/*.yaml
```

1. **Load.** pandas repairs dates, amounts and names written in several ways. Every row ends up loaded, marked as repeated, or set aside with a reason. None disappears silently.
2. **Calculate.** A YAML catalog holds 22 indicators. Each has its definition in both languages, unit, target, owner, SQL and output columns.
3. **Check.** Five figures are compared with the reports of the systems they come from, after every load.
4. **Show.** The API reads the catalog, and the screens take names, formats, targets and definitions from it.

## Decisions and tradeoffs

- **The SQL lives in the catalog, not in the code.** Definition, query and target sit together, so they can be reviewed together. The cost is that the catalog needs its own validation, so the app refuses to start with a broken one.
- **Rates are calculated from the rows.** The margin of a sector is never an average of monthly margins, because that gives a wrong number that looks right.
- **A load is all or nothing.** It runs in one transaction, one at a time. If it fails, the portal keeps the figures it had.
- **The server decides who sees what.** An account without an area gets a 403 from the API, not just a shorter menu.
- **The filters live in the address.** A view can be shared, and the back button works.
- **SQLite on a laptop, PostgreSQL on a server.** There is nothing to install to try it. In exchange, the SQL has to work on both, so the same tests run on both.
- **A fixed cut-off date.** The sample data ends on November 30, 2026, so the demo looks the same whenever you open it.
- **Read-only.** Visitors can run the checks again, but nobody can edit data or targets. A real product would also need user management and password recovery.

## Run it

You need Node 24 and Python 3.12, or later versions.

```bash
npm install
npm run setup       # creates api/.venv and installs the Python packages
npm run dev
```

Open http://localhost:5174 and pick an account. The first start creates the database and loads the sample files.

| Account | Sees |
| --- | --- |
| `grace@northvale.example` | Every area, and runs the checks |
| `lucia@northvale.example` | Sales |
| `ben@northvale.example` | Projects |
| `omar@northvale.example` | Safety |

The password for all of them is `demo-2026`. It is public on purpose.

Two environment variables are optional. `DATABASE_URL` points to a PostgreSQL database. `CRON_SECRET` opens `GET /api/jobs/load`, so a scheduler can run the load with that secret as a bearer token.

## Tests

```bash
npm test            # cleaning, indicators, API, access, formats and texts
npm run typecheck
npm run lint
npm run e2e         # a full visit on desktop and phone, with accessibility checks
```

The expected value of each indicator is worked out apart from the catalog, so a mistake in the SQL can't hide in its own test. Set `TEST_DATABASE_URL` to run the API tests on PostgreSQL. **They empty that database first**, so give them one of their own. The browser tests need `npx playwright install chromium` once, or `PW_CHANNEL=chrome` to use an installed Chrome.

This version hasn't been deployed yet. It has run on Windows with SQLite and with a local PostgreSQL 18.

## Sample data

Northvale Services, its people, clients, projects and figures are invented. `api/scripts/make_sources.py` generates the three files with a fixed seed, including their mistakes and the figure that doesn't match.

## Design

The screens use Plano, a small design system I made for my portfolio demos. `web/src/plano` is a copy of it, so this repository runs on its own.

## Stack

Python, FastAPI, pandas, SQLAlchemy, Alembic, Pydantic, PostgreSQL or SQLite, React 19, TypeScript, Vite, Tailwind CSS 4, ECharts, pytest, Vitest, Playwright.
