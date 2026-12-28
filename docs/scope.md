# KPI portal with a checked catalog: scope

Portfolio demo 2 of 5 · December 28, 2026 · Status: approved December 28, 2026, with two languages and two color modes added

## Purpose

Show, in a two-minute visit, that Juan David can take messy exports from several systems, turn them into figures people can trust, and present them well. Demo 1 covers full stack and AI. This one covers Python, data and charts.

## What a visitor does

1. Opens the link and picks an account. The general manager sees every area; the safety lead sees only Safety.
2. Finds the indicator that is off target on the overview and opens its area.
3. Clicks a bar to filter the whole page, and opens a figure to see how it is calculated: definition, SQL, source, last load and the data as a table.
4. Opens Checks, where one figure doesn't match its source report, and sees which records cause the difference.

## What gets built

- **Six screens:** sign-in, overview, Sales, Projects, Safety and Checks. They work on phone and desktop and use the shared design system in blue.
- **Two languages and two modes:** English and Spanish, light and dark. The first visit follows the browser, and the choice is remembered.
- **Sign-in:** four invented accounts, hashed passwords, sessions that end after eight hours and a limit on failed attempts.
- **Three sources that don't look alike:** a CRM export in CSV, a project ledger in Excel and a safety log in JSON. They have repeated rows, mixed date formats and names spelled in several ways.
- **A load step in Python:** pandas cleans each source. Rows it can't use are set aside with a reason, never dropped silently.
- **A catalog of about 20 indicators in YAML:** each one has its definition in both languages, unit, target, owner, SQL and output columns. The API, the screens and the tests all read it.
- **Checks:** every figure with a source report is compared with it. A scheduled job loads the data and runs the checks, and the manager can also run them from the screen.
- **Access by area:** the server decides which areas an account can read. Hiding a menu item is not the protection.
- **Charts with a job:** targets as bullet meters, trends, a sales funnel, budget against actual cost by project, and an incident heatmap. Every chart can be read as a table.

## Stack

Python 3.13, FastAPI, pandas, SQLAlchemy 2 with Alembic, Pydantic · PostgreSQL, or SQLite on a laptop · React 19, Vite, TypeScript, Tailwind 4 and ECharts · pytest, Vitest and Playwright. Hosted on Vercel and Neon.

## Left out

Editing indicators or targets on screen, user management, live connections to a BI tool or CRM, forecasts, and PDF or Excel export.

## Decisions

- **SQL lives in the catalog, not in the code.** Adding an indicator means adding an entry and choosing its chart. The cost is that the catalog needs its own validation, so the app refuses to start with a broken one.
- **Rates are never averaged from other rates.** Each level of detail is calculated from the underlying rows.
- **Python for the back end instead of reusing demo 1's TypeScript.** The work here is cleaning and calculating, and it shows a second language.
- **A fixed cut-off date.** The sample data ends on November 30, 2026, and the screens say so, so the demo looks the same whenever it is opened.
- **Read-only for visitors.** Nobody can change the data, so no private copies are needed.
- **Everything is fictional:** Northvale Services, its people, clients, projects and figures. A script with a fixed seed generates the three files.
- **Language:** the app speaks English and Spanish. The code and the README are in English.

## Done when

- A new visitor can complete the four steps above on the live site, on a phone and on a computer.
- Tests cover the cleaning of each source, every indicator against a hand-checked result, the planted mismatch, access by area, and one full run in the browser.
- The catalog's SQL gives the same results on SQLite and PostgreSQL.
- The README covers the problem, screenshots, the architecture, the main decisions and tradeoffs, and how to run it.
- A scan of the files and the Git history finds no company names, real data or secrets.
- Juan David has reviewed it and approved publishing.

## Size and order

About 4,000 lines including tests, in four steps: sample data and cleaning, catalog and API, charts and screens, then review and publishing. New parts such as dark mode, language switching, sparklines and tables go into Plano first, so the next demos can use them.
