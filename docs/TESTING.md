# Testing

What each test layer is for, where it lives, and when a change needs it. Read this before you
write a test. To change a rule, change this file in its own pull request.

Use the cheapest layer that proves the change. Slow end-to-end tests are the last choice, not the
default.

## 1. The layers

| Layer | Purpose | Location | Runner | Command |
|---|---|---|---|---|
| Unit | Pure logic: helpers, schemas, formatters. No database, no network. | Next to the source, as `*.test.ts` | Vitest, project `unit` | `npm run test:unit` |
| Database | Code that reads or writes data: the data layer, migrations, constraints. | `tests/db/` | Vitest, project `db` | `npm run test:db` |
| End-to-end | A public page or route in a real browser: load, accessibility, widths, cache behavior. One smoke test per admin editor. | `tests/e2e/` | Playwright and axe | `npm run test:e2e` |
| UI component | A client component: its states and what it shows. Its Server Actions are passed in as plain functions or mocked at their module (section 3). | Next to the source, as `*.test.tsx` | Vitest, project `component` (jsdom, Testing Library) | `npm run test:component` |

`npm test` runs the unit, component, then database tests. CI and `npm run check` run it, so they
keep the same coverage. `npm run test:e2e` runs on its own, after `npm run build`. One database
test, `tests/db/render-once.test.ts`, also serves the production build: run `npm run build` first,
or it checks an old build.

### Which layer a change needs

| Change | Required test |
|---|---|
| A helper, a Zod schema, a formatter, any pure function | Unit |
| The data layer, a query, a migration, a constraint | Database |
| A Server Action or API route | Database (it calls the data layer). Add e2e only for what the browser sees. |
| A new public page | End-to-end: load, axe, and no sideways scroll at phone, tablet and desktop widths |
| A new admin page or editor | One end-to-end smoke test (it opens, saves one change and shows the result). Its behavior: component and database tests |
| A change to how an admin editor behaves | Component test (what it shows, what it sends) and database test (what the save writes). No new end-to-end test |
| A new cached public page | End-to-end: the stale-data case (`docs/CONVENTIONS.md`, section 5) |
| An operations route such as `/api/health` | End-to-end: its response shape is a contract |
| A bug fix | A test that fails before the fix, at the cheapest layer that can show the bug |

A change may need more than one layer. A test at a lower layer does not replace one the table
requires at a higher layer.

### Unit tests

- Colocate: `foo.ts` has `foo.test.ts` in the same folder. Do not add a `tests/unit/` folder.
  Test-only helpers shared by several layers live in `tests/support/`, with their own colocated
  tests.
- A unit test must run without Postgres and without a `.env` file. It does not import the data
  layer or the database client.

### Database tests

- Run against the real test database. Never mock Prisma or the data layer.
- The test setup reads `.env.test` (not `.env`). A value already in the environment wins, which
  is how CI sets its throwaway database.
- Test files run in parallel, 4 workers. Before the run, `tests/db/global-setup.ts` migrates the
  `_test` database and copies it once per worker (`..._w1_test` and so on); each worker uses its
  own copy, and the run drops the copies. Do not share state between files.
- **Deletes test every dependent record (user, 2026-12-01).** A change that deletes a record
  gets a database test where the record has every kind of record that can point at it, and
  those records have theirs, all the way down: for a segment, lineup entries with their
  instruments, notes, citations, references, vocal entries and lyrics. The test deletes through
  the save path and checks that everything is gone in one changeset, and that undo brings it
  back once undo exists. Build the list from the model (what points at a record), not by hand,
  so a new model is covered. Why: HSA-226 deleted lineup entries but not their instruments; the
  tests used guests with no instruments, and 167 real segments would have failed at save.
  (test; review)

### End-to-end tests

**What they are for (user, 2026-12-09).** Browser tests protect the public site, the part readers
see. The admin gets one smoke test per editor; its behavior is tested in component and database
tests, which run in seconds and do not flake. Decision log: `docs/decisions/plan.md` in the
private planning repository.

- **Public pages:** every page at phone, tablet and desktop widths, with the axe scan.
- **The admin:** one smoke test per editor, at two widths: the tablet project (an iPad in landscape,
  1080 px, the narrowest width the admin is used at) and the desktop project. Every admin test
  lives in a file named `admin-*.spec.ts`: `playwright.config.ts` skips those files in the phone
  project. An admin file that sets its own sizes (`signInAdminAtSize`) is `admin-*.tablet.spec.ts`.
  Never put an admin test in another file. Browser-only features (sign-in, passkeys) keep their
  own admin tests.
- **A flaky test never blocks.** A test that fails and then passes on the same code twice is
  quarantined the same day: mark it `test.fixme` with a comment that names its ticket, and create
  the ticket. Fix it by waiting for what the page shows when it is done (the saved message, the
  server's answer), never by a longer fixed timeout.
- **Where they run:** on a pull request only when it changes page content (`.github/workflows/ci.yml`
  lists the paths); on `main` after every merge; and the read-only smoke tests on every release.
- Run against the production build (`npm run build` first).
- They write to the test database only (`.env.test`, or the address CI sets). `playwright.config.ts`
  refuses any other name. Use `tests/support/e2e.ts` for `test`: it gives each test its own client
  address, so the rate limits of parallel tests do not collide. Use unique emails (`uniqueEmail`).
- Use them only for what needs a browser. Logic that a unit or database test can prove does not
  belong here.

### Speed

Short runs, not longer time limits (HSA-542).

- **Target:** the median e2e step of a CI job is at most 1.5 min for phone, 2.5 min for tablet and
  2.5 min for desktop. A whole Playwright job takes at most 4 min.
- **Limits in CI:** 4 workers, and 15 s for each test (`playwright.config.ts`). A test that
  needs more is stuck, or does too much. Split it, or make it wait for what the page shows.
  A file that cannot fit sets its own limit at its top, with the reason. Only
  `admin-show-layout.tablet.spec.ts` does.
- **A test runs only in the projects that need it.** A file named `*.desktop.spec.ts` or
  `*.tablet.spec.ts` runs in that project only: its tests set their own sizes, or one size is
  enough. Never call `test.skip` on the project name; move the test to such a file instead.
- **No fixed sleeps.** Wait for the state that the test measures: the element shown, the page
  hydrated (`tests/support/hydrated.ts`), the saved message.

## 2. UI component tests

The first stateful client component (the agent token form, HSA-33) brought this layer.

- Use it for a client component's own behavior: what it shows in each state, and what it sends to
  its action. Pass the Server Action in as a `vi.fn()`, or mock its `"use server"` module
  (section 3). Do not test server components here:
  they get end-to-end coverage.
- Browser APIs that jsdom lacks (passkeys) are tested end to end with a virtual authenticator
  (`tests/e2e/admin-passkey.spec.ts`).

## 3. Mock rule

**Mock only outside services. Never mock our own database or our own code.**

- **Our database:** tests that touch data use the real test database, `still_unsung_test`
  locally and the throwaway Postgres container in CI. Reset it between tests: delete the rows the
  test made, or truncate the tables in `beforeEach`.
- **Outside services** (Google sign-in, DO Spaces, the error tracker): each gets one shared fake,
  at the edge, in `tests/support/`. Build the fake with the first test that needs it. Do not
  write a new fake per test.
  - Sign-in: fake only Google's reply. Our own session and role checks run for real, with a
    seeded test user. The fake is `tests/support/fake-google.ts`: an OpenID Connect server that
    Playwright starts beside the app. A test picks the Google user with a cookie. The app reads
    the fake's address from `AUTH_GOOGLE_ISSUER`, which only the test setup sets.
  - Passkeys: no fake. The tests use Chromium's virtual authenticator, so the real WebAuthn
    steps run.
- **Time and random values:** freezing the clock and fixing random values is allowed. It controls
  inputs. It does not fake behavior.
- **Failure paths:** use a real failure where practical. For "database down", point the client at
  a closed port such as `127.0.0.1:1`.
- **Our own code:** no `vi.mock` of a module in `src/`. If a unit is hard to test without a mock,
  split out the pure part and test that.
- **Server Actions are the edge:** the one exception. A component test may `vi.mock` a module
  that starts with `"use server"`, because the action is the component's network boundary.
  Check what the component sends to it. A database test checks what the action does. Put a
  shared fake for several actions in `tests/support/`, never in `src/`.

## 4. The test database and its guard

- **No test connects to staging or prod.** The one exception is the smoke tests
  (`tests/smoke/`, `playwright.smoke.config.ts`), which a release runs against the live site.
  They only read: no sign-in, no write, no database address. They name no record; each test
  follows the first link of its kind. `npm run test:e2e` never runs them.
- Locally, database tests use their own setting. Copy `.env.test.example` to `.env.test`. The
  file is git-ignored. `.env` points at the dev database, and tests never read it.
- Create the database once, then apply the migrations to it:

  ```bash
  psql -p 5433 -d postgres -c "create database still_unsung_test owner still_unsung;"
  npm run db:deploy:test
  ```

- A guard (`tests/support/assert-test-database.ts`, called from `tests/db/setup.ts`) stops the run
  unless the database name ends in `_test`. It fails with a message that names the database.
- New database tests must not remove the guard or read the database address any other way.

## 5. Synthetic test data

Test data is synthetic: never copy production rows into a test, a seed or a fixture.

- **Factories** build rows for database tests: one `buildEvent()`-style function per entity,
  in `tests/support/factories/`, with sensible defaults and an overrides argument. A factory
  creates the row through the real database client. Build the first factory with the first
  test that needs one.
- **Fixtures** (plain objects in the test file) are enough for unit tests of pure functions.
- Use obviously fake names and values: "Test Venue", dates such as 1999-01-02. Make unique values
  (slugs, emails) from a counter, so reruns do not collide.
