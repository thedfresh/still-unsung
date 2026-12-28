# still-unsung

Code base for [StillUnsung.com](https://stillunsung.com), the Robert Hunter Performance Archive.

This is the rebuilt app. It is not live yet: the current site still runs from the old codebase
until cutover.

## Stack

| | Version | Notes |
|---|---|---|
| Node | 26 (Active LTS) | Pinned in `.nvmrc` and `engines` |
| Next.js | 16 (App Router, Cache Components) | |
| React | 19 | |
| TypeScript | 5.9 (strict) | TypeScript 7 can't read Next's generated route types yet; move up when Next supports it |
| Prisma | 7 | `prisma-client` generator with the `pg` driver adapter |
| PostgreSQL | 18 | |
| Tailwind CSS | 4 | |
| Zod | 4 | Input validation ([docs/CONVENTIONS.md](docs/CONVENTIONS.md)) |
| Vitest | 5 | Unit and database tests |
| Playwright + axe | 1.65 / 4.14 | Smoke and accessibility tests: public pages at phone, tablet and desktop widths, one smoke test per admin editor at landscape tablet and desktop |

## Getting started

Prerequisites: Node 26 and PostgreSQL 18. On macOS with Homebrew:

```bash
brew install node@26 postgresql@18
```

Run Postgres 18 on port 5433 so it can sit beside an older Postgres on 5432: set `port = 5433`
in `/opt/homebrew/var/postgresql@18/postgresql.conf`, then start it:

```bash
brew services start postgresql@18
```

Create the local role and databases:

```bash
psql -p 5433 -d postgres -c "create role still_unsung login password 'still_unsung' createdb;" -c "create database still_unsung_dev owner still_unsung;" -c "create database still_unsung_test owner still_unsung;"
```

Then install, configure and migrate:

```bash
npm install
cp .env.example .env
cp .env.test.example .env.test
npm run db:migrate
npm run db:deploy:test
npx playwright install chromium
```

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run build` | Type check, lint, copy detector, production build, then the plain public server. Any type error, lint warning or new copied code fails it |
| `npm run build:public` | Build the plain public server alone into `build/public-server/` (`src/public-server/`), with one browser bundle per island kind |
| `npm run start:public` | Run the plain public server (port 3100). It hands every request it does not serve to Next.js at `PUBLIC_SERVER_NEXT_URL` (default `http://127.0.0.1:3000`); it needs `DATABASE_URL`. `PUBLIC_SERVER_STORE_PAGES=on` keeps one built show list for `/shows` and the date addresses (off by default). Health: `/_public/health` |
| `npm run compare:public` | Run `next start` (port 3000) and the plain public server (port 3100) side by side, both with `.env`, to compare them |
| `npm run measure:public -- <address>…` | With `compare:public` running: the HTML bytes, the gzip bytes, the script files and their bytes (raw and gzip), the server time, and the Node and Postgres processor time per request of each address on both servers, as a table (Postgres time needs Postgres on this machine, not in a container) |
| `npm run measure:shows` | On the generated archive in the test database: the split of one plain `/shows` request into its queries (Postgres time and rows), the read with the card data and its parts (the filter facts, the card rows, the card building), and the HTML, each with wall and processor time. It seeds its own archive, so it is not part of `npm test` |
| `npm run copies` | The copy detector alone (jscpd against its baseline; `docs/CONVENTIONS.md`, *Guardrails*) |
| `npm run icons` | Build the favicon and app icons from the SVG sources in `design/icons/`. Never edit the generated files by hand |
| `npm run start` | Serve the production build |
| `npm test` | Unit, component, then database tests. Same as `npm run test:unit`, `npm run test:component` and `npm run test:db` |
| `npm run test:unit` | Unit tests only. No database needed |
| `npm run test:component` | Client component tests in jsdom. No database needed |
| `npm run test:db` | Database tests, against the test database from `.env.test`. Refuses any database not named `*_test` |
| `npm run test:e2e` | Playwright smoke and accessibility tests against the production build (run `npm run build` first) |
| `npm run check` | The build and every test, the browser tests too. Those are off for now: run `npm run build` and `npm test` instead |
| `npm run db:migrate` | Create and apply a migration locally (Prisma Migrate) |
| `npm run db:deploy` | Apply pending migrations (staging and prod) |
| `npm run db:deploy:test` | Apply pending migrations to the test database from `.env.test` |
| `npm run db:seed` | Load the synthetic sample archive into the database from `.env`. It skips a database that already has shows |
| `npm run db:create-admin` | Make the curator's ADMIN user from `CURATOR_EMAIL` in `.env`. Safe to run again. See *Admin sign-in and agent edits* |
| `npm run db:import-legacy` | Rebuild the database from `.env` out of the restored old database. See *Import from the old database* |

## Database limits

The web app's database client (both servers) cancels one statement after 10 seconds. Set these
variables to change the limits, in milliseconds:

| Variable | Default | What it limits |
|---|---|---|
| `DB_STATEMENT_TIMEOUT_MS` | 10000 | One statement. A page whose query hits it shows the error page |
| `DB_IDLE_IN_TRANSACTION_TIMEOUT_MS` | 120000 | A transaction that sits open with no statement |
| `DB_CONNECTION_WAIT_MS` | 10000 | A request that waits for a free connection (the pool holds 10) |

The import, the seed, migrations, backups and scripts do not use these limits.

## Data model

The schema in `prisma/schema.prisma` has one `Entity` row for each fact record, and the record shares its id.
Read the comments at the top of the file first. The migration also adds what Prisma cannot express: the
`pg_trgm` extension, check constraints and byte-order sort keys. `tests/db/constraints.test.ts` tests them.
The seed (`prisma/seed/`) holds the starting values for the editable lists and a small invented sample
archive. It contains no production data.

## Admin sign-in and agent edits

The admin uses Auth.js (Google or a passkey); sign-up is closed and the site stores no passwords.
Roles are `ADMIN` and `AGENT`; `getCurrentUser()` in `src/lib/current-user.ts` is the one function
that returns the signed-in user. Agents edit content only through the MCP server, with preview
and apply; rules in `docs/CONVENTIONS.md`, section 11. Set-up steps are in the private planning
repository's runbooks.

An agent token applies its own preview only when `AGENT_SELF_APPLY=true` is in the environment.
Without it, `apply_changes` is refused and the admin applies the preview from the pending list.
Staging and prod set it to `true`. A restart applies a change to the setting.

After a change to `prisma/schema.prisma`, run `npm run db:content-model` to refresh
`src/lib/content-model.json`.

## Import from the old database

`scripts/import-legacy/` copies a restored copy of the old database into the new schema
(`npm run db:import-legacy`). It reads private files that stay outside this repository; the
set-up steps are in the private planning repository's runbooks. Each run empties the target
database and rebuilds it; the script refuses any target not named `*_dev`, `*_test` or `*_staging`.
The name check is not enough alone: a database can be renamed. So the import also refuses a
database that holds the source-of-truth marker, a one-row table (`source_of_truth_marker`). The
check is the first step of the run, before any write, and no setting turns it off. On the switch
day, run `npm run db:set-source-of-truth` once against the new prod database; it refuses when the
marker is already set. The marker is data, so `pg_dump` and `pg_restore` carry it and a rename
keeps it. A staging or local copy restored from prod must clear it after the restore, never prod
itself: `DELETE FROM source_of_truth_marker;` (the staging refresh must do this; HSA-430).
The tests run the whole import against a small invented copy of the old tables
(`tests/db/import-legacy.test.ts`).

Before `ANALYZE`, the import applies the reviewed list's `REVIEWED_ACTIONS` (merge a show, move a
segment) through the shared save, as an admin user it makes (`legacy-import@import.invalid`). A
refused action stops the run. The npm script registers `scripts/import-legacy/register-alias.mjs`,
so plain Node can load the save.

`IMPORT_LYRICS_FILE` is optional. It names a private JSON file with lyric texts: books, and for
each work its passages and its book versions with their places. The file must be outside this
repository. Its format and checks are in `scripts/import-legacy/lyrics-file.ts`. Right after the
works, the import makes a source for each book, and the passages, versions and places
(`step-lyrics.ts`). A work is an old work by its legacy ID (`songs:123`) or a new one. A bad file,
an unknown work or person, or a place that names no passage stops the run. When the setting is
not set, the step makes nothing and the report says so.

`IMPORT_RECORDINGS_FILE` is optional. It names the private JSON file with the Live Music Archive items
(`scripts/recordings/README.md` tells how the fetch script makes it). The file must be outside this
repository. After the links step, the import makes one recording for each item (a 16-bit and a
24-bit item of one source make one recording with two links). An item that covers several shows
of the night makes one recording on each show; an item whose correction names its shows goes to
exactly those shows. The import lists the items it cannot place.
When the setting is not set, the step makes nothing and the report says so. The plan is in
`scripts/recordings/import-plan.ts`.

The import runs `ANALYZE` as its last database step, so the planner has fresh statistics. When you
restore a database dump by hand instead (a copy of staging or prod), run `ANALYZE` after the restore.

## CI

GitHub Actions (`.github/workflows/ci.yml`) runs on every pull request and every push to `main`.
When a change touches only Markdown, `docs/` or the licence, the build-and-test job is skipped
(it still reports, so merging is not blocked). Otherwise it runs: install, apply migrations to a throwaway Postgres 18, `npm run build` and `npm test`. A failing step fails the check, and a red check blocks merging.

The Playwright and accessibility tests are off in CI for now (the `e2e` job). When they are on: on
failure the Playwright traces are attached to the run. The browser suite runs in parallel jobs,
one for each project: phone, tablet (an iPad in landscape, 1080 px) and desktop. Public pages run
at all three. The admin runs at tablet and desktop: the phone project skips every
`tests/e2e/admin-*.spec.ts` file. A pull request runs the browser jobs only when it changes page
content; `main` runs them after every merge (`docs/TESTING.md`).

CI and the Claude agent run inside Playwright's container image
(`mcr.microsoft.com/playwright`, tag pinned in both workflows), which already has Node 26, Chromium
and its system libraries, so runs never wait on Ubuntu's package servers. Shared setup steps live
in `.github/actions/setup`, and each step has a time limit so a bad runner fails in minutes.
When `@playwright/test` or the Node version in `.nvmrc` changes, change the image tag to match;
the setup step fails with a clear message if the image's Node and `.nvmrc` disagree.

## Claude agent

`.github/workflows/claude-agent.yml` lets Claude work Jira tickets and answer `@claude` on pull
requests. Setup and how it works: `docs/agent-workflow.md` in the private planning repository.

## Deploy and release

A merge into `main` deploys nothing. Staging and prod change only when the user starts a
**staging deploy** or a **release** by hand. Server setup and the runbook are in the private
planning repository.

**Staging.** `.github/workflows/deploy.yml` (Actions → Deploy → Run workflow), by hand only. It
takes a commit on `main` with a green CI run (empty: the head of `main`) and sends the build CI
tested for it to `/srv/staging/refresh.sh` on the droplet (`scripts/deploy/staging-refresh.sh`).
When GitHub no longer keeps that build, the workflow builds the commit again. The droplet never
builds: new prod runs on it too. The script unpacks the build and restores the newest prod backup into staging, with staging's own
sign-ins. It uses the GitHub environment `staging` and its own key. For quick checks of page
changes, use `npm run dev` on the Mac.

**Release to prod.** `.github/workflows/release.yml` (Actions → Release → Run workflow). No
server builds the app.

1. The name is `release-YYYY-MM-DD`, or `release-YYYY-MM-DD.n` for a second release that day.
   The commit is the one staging runs, unless you give another. Both are inputs.
2. The workflow uses the build CI tested for that commit (`scripts/deploy/pack.sh`). When GitHub
   no longer keeps it, the workflow builds the commit again.
3. The release job runs in the `production` environment, so it waits for the required reviewer.
4. It takes a prod backup. The job stops with a clear message when the server has no backup
   script (`backup-prod.sh`, HSA-17). It lists the pending database migrations in the job summary.
5. It sends the build. An installed copy of `scripts/deploy/release.sh` unpacks it into a folder
   named by the tag, installs packages and applies pending migrations.
6. The new release starts on a second port. nginx switches to it only after the health check
   passes; then the old release stops.
7. Read-only smoke tests (`npm run test:smoke`, `tests/smoke/`) run against the live site. A
   failure switches back to the release before, and no tag is made.
8. After the smoke tests pass, the workflow creates the tag and a GitHub release. Its note lists
   the pull requests merged since the last `release-*` tag, with their HSA keys
   (`scripts/deploy/release-tools.mjs`).

**Backup watch.** `backup-prod.sh` runs hourly on the droplet and writes the time of each checked
upload to `/srv/prod/state/last-backup`. Prod's `/api/health` reports it as `backup.last` (the
setting `BACKUP_STAMP_FILE`). The "Backup watch" workflow reads it every hour at :47 and fails, so
GitHub emails the user, when the health check does not answer or the newest backup is more than
75 minutes old: one missed backup is enough. The repository variable `BACKUP_WATCH_URL` names prod's health address.
GitHub often starts that workflow hours apart, so Sentry is the quick alarm: after each checked hourly
upload the script sends one message to the Sentry monitor `prod-backup`, which emails the user when it
does not come on time. It uses `SENTRY_DSN`; with no key, nothing is sent.

**Roll back.** Run the Release workflow with the action `rollback` and the tag to return to. With
no tag, it returns to the release before the live one. The server keeps the last few releases; for
an older tag, release it again. A rollback does not undo a migration, so migrations stay additive
(`docs/CONVENTIONS.md`). A migration that damaged data needs the backup taken before the release.

The deploy key can only run `scripts/deploy/ci-gate.sh`: deploy a tag and commit, roll back, read
the status, list applied migrations, take a backup.

## Health check

`GET /api/health` reports `{"status":"ok","version":"0.1.0","checks":{"database":"ok"}}` with HTTP 200, or HTTP 503
when the database is unreachable. `version` is the `version` in `package.json`. On the server, a
`release` field also gives the live release: `{"tag":"release-2026-12-10","commit":"<40 characters>"}`.
Deploys use the check to decide when to switch traffic.

## Traffic counting (Umami)

Visits are counted with Umami, with no cookie. Two settings turn it on, for the Next.js server
and the plain public server alike:

| Setting | Meaning |
|---|---|
| `UMAMI_WEBSITE_ID` | The website ID from the Umami account (a UUID). With none, or a value that is not a UUID, no page holds the script. |
| `UMAMI_SCRIPT_URL` | The script address. It must be https. Default: `https://cloud.umami.is/script.js`. |

The script loads with `defer` on the public pages only. It is never on the admin or sign-in pages.
The page views leave out the query string. The public search sends one custom event, `search`,
with the words (trimmed, at most 100 characters), whether anything was found, and how the visitor
searched (`results` page, `suggestion` picked, or `typing` with no suggestion, after a pause of two
seconds). A repeat of the same words within a minute counts once. The admin search and the list
filters send nothing. The script respects the browser's "do not track" setting, and nothing is
sent when the ID is unset or the script is blocked. The 404 page holds no script, because an
admin's bad address ends there. The credits page names the count, and the words, only when the ID
is set.

The script loads from `cloud.umami.is` and posts to `gateway.umami.is`. The content security
policy has no `script-src` or `connect-src` yet, so it blocks nothing; add both hosts there if that
changes.

## Logs and error reports

Both servers (Next.js and the plain public server) write one JSON line per event: on standard
output for info, on standard error for warnings and errors. A line holds a fixed message, plain
fields and, for an error, its name, code, first message line and stack frames. Never the whole
error object, a query string or record text.

Next.js prints the raw error itself, before our line. That output is not ours to filter; the
structured line and the report are the ones we control.

Uncaught errors go to Sentry when a key is set. With no key, nothing starts and nothing is sent.
Add these two settings to the server's environment on staging and prod, then restart the
servers (`.env.example` lists them):

| Setting | What it is |
|---|---|
| `SENTRY_DSN` | The project's key |
| `SENTRY_ENVIRONMENT` | `staging` or `production` |

The servers read both at run time, so a package built elsewhere needs no build setting. The
browser gets its key from the server (`GET /api/reporting-config`, empty when no key is set) on
its first error, and loads the reporter only then. A page loads no reporter code until an error
happens, and none with no key. The release name is the live release tag, when the server has a
`.release` file.

Errors that the code catches and answers as "internal" (API routes, admin saves, MCP tools) are
logged and reported too. An expected error (a not found, a bad input) is not. The same error is
reported once, and the same error at most three times a minute for each process, so an outage
does not use up the monthly quota. Reports hold no IP address, cookie, header, request body,
query string, user detail, local variable or record text, and no replay or tracing runs. A
database library error sends its type and stack, never its message (`src/lib/reporting/`).

On the plain server an unhandled rejection still ends the process with code 1, as Node does, so
PM2 restarts it. The report goes out first. One failing section still fails its page there.

## Rules

Test layers, the mock rule and test data: [docs/TESTING.md](docs/TESTING.md).

The full engineering conventions (where code goes, validation and errors, caching, migrations,
component size, performance) are in [docs/CONVENTIONS.md](docs/CONVENTIONS.md). In short:

- Schema changes go through Prisma Migrate only, never `prisma db push` against staging or prod.
  Keep changes additive so deploys stay zero-downtime.
- This repo is public: no secrets, and no bulk data (dumps, lists of records, private notes).
  An old ID, a name or a short quote is fine when the work needs it. Test data is invented.
- Every page must pass WCAG 2.2 AA (axe). The public site works at every width from a
  phone up; the admin on a tablet in landscape and on a desktop, never on a phone or a portrait
  tablet (phone edits go through the MCP server).
