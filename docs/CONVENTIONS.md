# Engineering conventions

The rules for code in this repository. A reviewer may send back a change that breaks one. To
change a rule, change this file in its own pull request. The code and its tests describe how
things work; this file holds only the rules.

Each rule names its guard:

- **build**: the type check or a lint rule fails `npm run build`;
- **test**: a named test fails;
- **speed check**: the CI speed check of the generated archive (*Guardrails*);
- **review: R<n>**: the independent reviewer checks item R<n> of section 15;
- **unchecked**: no guard exists yet.

## Principles

1. **One decision, one place.** When two parts of the system (public pages, admin, MCP, import)
   make the same decision about the data (what counts, what is public, what a record is called,
   the order, how a value reads), it is one function that everyone calls. Stored facts are only
   read.
2. **Shared before second use.** A decision gets its shared home before a second part needs it.
   Extracting it is part of the second ticket, never a follow-up.
3. **Shared code lives where it can be found:** in a folder named for its job, never in the file
   of its first user. One record type's folder never imports from another type's folder.
4. **Every rule names its guard** (a test, a lint rule, the speed check or a review item). Mark a
   rule with no guard as unchecked. Tests and lint stay fast. The speed check runs on a
   generated archive, never on real data.
5. **The documents describe what exists.** This file lists only built, checked modules and
   rules. Planned work lives in Jira. Decisions and their reasons live in the private decision
   logs.

### Guardrails

Each exception list below holds today's files only, with a one-line reason. A ticket that moves
the code deletes its entries. Never add an entry; move the code instead.

- **Copy detector** (`scripts/guardrails/copies.mjs`, in `npm run build`). A clone that is not in
  its baseline fails the build. After you remove copies, run
  `node scripts/guardrails/copies.mjs --prune` and commit the smaller baseline. (build; test:
  `scripts/guardrails/copies.test.ts`)
- **Lint by syntax tree** (`scripts/guardrails/lint-rules.mjs`; folders and exceptions in
  `lint-config.mjs` and `lint-exceptions.mjs`), on `src/` only. (build; test:
  `scripts/guardrails/lint-rules.test.ts`)
  - *Folder boundaries:* a file of one record type never imports a file of another type.
  - *Rule identifiers:* `isPublic`, `includeInStats`, the show-status and extent values, a
    comparison, range or sort on `dateYear`, `dateMonth` or `dateDay`, and a name sort appear
    only in the owner folder of that rule. A check that a date part is known is allowed
    everywhere.
  - *Raw SQL* only in the foundation folders under `src/lib/data/` (`counting`, `visibility`,
    `order`, `search`), in the timeline card reader `src/lib/data/cards/`, and in
    `src/lib/data/shows/edit-history.ts`.
- **Agreement test** (`tests/db/agreement.test.ts`). One seeded database with the hard cases.
  Each foundation asserts that every surface gives the same answer. (test)
- **Generated archive** (`tests/db/realistic-archive.test.ts`). 850 shows with private records
  at every level. (test)
  - *Leak test:* no public page load, and no page the plain server draws, shows a private record
    or a `PRIVATE` field (section 13, *What the curator keeps private*).
  - *Speed check:* each page load against its budget (5 ms a record query, 15 ms a whole-archive
    pass, 40 ms and 15 queries a page). The budgets report only, until `ENFORCE_SPEED_BUDGETS`
    is set. A page with a `limit` on its queries and rows fails.
  - *Song numbers:* on every show, the numbered rows are the counted plays of `countedIn`.
  - A new public page adds its load to `tests/support/page-loads.ts`.
- **One render per request** (`tests/db/render-once.test.ts`). Keep `partialPrefetching` off in
  `next.config.ts`: on, it renders every page twice. The test needs a build. (test)
- **Shared-modules line.** Every pull request description has a line that starts
  `Shared modules used or created:` and names them, or says "none". (test:
  `scripts/pr-body.test.ts`)
- **Catalogue test** (`scripts/guardrails/catalogue.test.ts`). It fails when a path in the table
  below does not exist, when a folder under `src/lib/data/` has no row, or when a row is too long.
  (test)

## Catalogue of shared modules

One row per decision about the data: the module that makes it, and its guard. Add the row in the
ticket that builds the module. Before you write a decision about the data, find its row here.

A row says which decision, never how it works: that is in the module's comments and tests. Write at
most 45 words for the decision and 70 for the row. (test: `scripts/guardrails/catalogue.test.ts`)

| Decision | Module | Check |
|---|---|---|
| Visibility: is a record public, through its parent too | `src/lib/data/visibility/rules.ts` (`visibleWhere`, `hiddenWhere`, `visibleSql`) | Lint; `tests/db/visibility.test.ts`; `tests/db/agreement.test.ts`; the leak test in `tests/db/realistic-archive.test.ts` |
| Which people and bands have a page: Hunter, his bands, and those who performed with him or have page text. Any other is plain text, with no search result; a writer's or act's address forwards (`personPageWhere`, `bandPageWhere`; `performerPageWhere` for people already found performing) | `src/lib/data/visibility/person-page.ts`, `src/lib/data/visibility/band-page.ts` | `tests/db/person-page.test.ts`; `tests/db/band-page-rule.test.ts` |
| Private fields: never public, never set by the agent | `src/lib/visibility/private-fields.ts` (the schema's `PRIVATE` and `AGENT-READ-ONLY` marks) | `src/lib/visibility/private-fields.test.ts` |
| Show order, the show index, previous and next | `src/lib/data/order/show-order.ts`, `show-index.ts`, `show-neighbours.ts` | Lint; `tests/db/show-order.test.ts` |
| Distinct set positions (save rule 9), segment sort keys (11) and bill positions (16) are also held by the database: three unique keys, deferred to the end of a save | `prisma/migrations/20261209160000_deferrable_order_constraints/`; `src/lib/data/order/order-keys.ts`; plain words in `src/lib/data/rules/database-words.ts` | `tests/db/constraints.test.ts` |
| Partial-date ranges: within, overlap, end after start | `src/lib/order/date-range.ts`; SQL `withinDatesSql` in `src/lib/data/order/sql.ts` | `src/lib/order/date-range.test.ts` |
| Date validity: a stored date can be | `src/lib/dates/validity.ts` (save rule 26) | `src/lib/dates/validity.test.ts` |
| A moment in the admin and the agent's lines: the date and the minute in UTC (`utcMinute`) | `src/lib/dates/utc-minute.ts` | `src/lib/dates/utc-minute.test.ts` |
| Name sort: a leading article and punctuation ignored | `src/lib/order/names.ts`; SQL `nameSortSql` | Lint; `src/lib/order/names.test.ts` |
| Positions and moves in an ordered list; which rows are new, moved or changed. One move is one change, though the save renumbers the rows around it (`moveKept`, `rowChanges`, `countedChanges`) | `src/lib/order/list-positions.ts`, `src/lib/order/move-item.ts`, `src/lib/order/row-changes.ts`; UI `src/components/admin/ui/list-row.tsx`, `src/components/admin/ui/pointer-drag.ts` | `src/lib/order/move-item.test.ts`; `src/lib/order/row-changes.test.ts`; `src/components/admin/ui/list-row.test.tsx`; `tests/e2e/admin-reorder.spec.ts` |
| Equal values, whatever the key order | `src/lib/same-value.ts` | `src/lib/same-value.test.ts` |
| Counting: a play, a show, a gap, a debut; every count; a card's mark of a segment (`cardMarkOf`, `cardMarkedSegments`) | `src/lib/data/counting/where.ts` and its folder (`card-marks.ts`); `src/lib/counting/play-marks.ts` | Lint; `tests/db/counting.test.ts`; `tests/db/agreement.test.ts`; `tests/db/timeline-cards.test.ts` |
| Show totals ("N shows" on place, band, person): every listed show, any type (`listedShowWhere`). Only a song's gaps and times played use `countedShowWhere` | `src/lib/data/counting/shows.ts`, `where.ts` | `tests/db/shown-and-totals.test.ts` |
| The song list's "Written by", "Sung by" and "Band or player": they pick performances, song by song, and one must pass all; the numbers, the header's setlists and years (`picked`), and the names offered follow them (`songPerformances`, `summariesOfSongs`, `performersOf`) | `src/lib/data/counting/performances.ts`; `src/lib/data/membership/performers.ts`; `lineupReader`, `bandPlayedReader` in `src/lib/membership/lineup.ts`; `listPublicSongs` in `src/lib/data/public/work-list.ts` | `tests/db/song-list-filters.test.ts` |
| The song list's quick "who wrote it" groups: one group a song (`writerKind`), the other form of "Written by"; a writer picked wins over a group; the counts follow the same rule | `writerKind` in `src/lib/data/labels/work-title.ts`; `listPublicSongs`; words `WRITER_GROUP_WORDS`; links `src/components/ui/list/choice-links.tsx` | `tests/db/song-list-filters.test.ts`; `src/components/ui/list/choice-links.test.tsx` |
| "Written by" on the song list: the writers' last names, words first ("Hunter/Garcia", "Traditional"); the whole name when two writers of the list share a last name; a doubtful credit's "?" (`writtenBy`, `writerLabels`) | `src/lib/data/labels/written-by.ts` | `src/lib/data/labels/written-by.test.ts`; `tests/db/song-list-filters.test.ts` |
| The place list's Country, State, Town and "Band or player": a pick narrows the venues and the header's counts; a band's or person's shows are the show list's (`showsOfEachWho`) | `src/lib/data/public/place-list.ts`; `showsOfEachWho` in `src/lib/data/shows/public-list.ts`; `placeList` in `src/lib/places/place-list.ts` | `tests/db/place-list-filters.test.ts` |
| How dates and times read on public pages: a range says each part once (`rangeWords`), a date in a sentence (`dateInSentence`: "on", "in", "possibly in"), lowercase am and pm, the page title with its label (`showPageTitle`) | `src/lib/data/wording/dates.ts`, `src/lib/data/wording/times.ts`, `src/lib/data/labels/show-title.ts` | `src/lib/data/wording/dates.test.ts`; `src/lib/data/wording/times.test.ts` |
| A song's note when people sat out: one "without" clause with commas and "or"; a doubtful absence keeps its own clause | `songLineupNote`, `songLineupLines` in `src/lib/shows/setlist.ts` | `src/lib/shows/setlist-line.test.ts` |
| Hunter sat out a song: "did not perform", or "probably did not perform" when the absence is marked probable. The only public "probably" | `probablySatOut` in `src/lib/shows/setlist-line.ts`; `satOutNote` in `src/lib/data/wording/shows.ts` | `src/lib/shows/setlist.test.ts` |
| Words sung and work left: a passage is sung, not heard or not sung (`passageState`); "N of M" documented per show and song; the filters "Words not done" and "Lyrics not groomed"; the segment panel's switch | `src/lib/data/progress/` (`rules.ts`; the list forms in `where.ts` and `lists.ts`); `playWhere` in `src/lib/data/counting/where.ts`; the switch's words in `src/lib/data/wording/passages.ts` (`PASSAGE_STATE_WORDS`); `src/lib/shows/draft-words-switch.ts` | `src/lib/data/progress/rules.test.ts`; `src/lib/shows/draft-words-switch.test.ts`; `tests/db/progress.test.ts`; `tests/db/words-switch.test.ts` |
| Place tree: the chain, what is inside, rolled-up counts and first and last shows; one name for two places told apart (`nameToldApart`) | `src/lib/places/tree.ts`, `src/lib/data/places/tree.ts` | `src/lib/places/tree.test.ts`; `tests/db/public-places.test.ts` |
| Name use: which shows use a name of a place; a show with no name of its own counts under the main name | `src/lib/places/name-use.ts`, `src/lib/data/places/name-use.ts` | `src/lib/places/name-use.test.ts` |
| A place's main name: the name the curator marked, else the last by position (`mainPlaceName`). Every read goes through one select or one SQL; none picks a name by its own order | `src/lib/data/labels/main-place-name.ts`; `src/lib/data/places/main-name.ts`; SQL `src/lib/data/search/place-name.ts`; `src/lib/data/wording/places.ts`; `src/lib/data/compound/main-name-pointer.ts` | `src/lib/data/labels/main-place-name.test.ts`; `src/components/admin/place-editor/place-editor.test.tsx`; `tests/db/place-main-name.test.ts`; `tests/db/place-source-editors.test.ts` |
| What the save tidies: trimmed text, a talk segment's parts | `src/lib/records/stored-text.ts`, `src/lib/counting/talk.ts` | `tests/db/editor-mcp-sync.test.ts` |
| Band group of a show, the band theme, the section of a band in the band list | `src/lib/band-group.ts`, `src/lib/band-theme.ts` | `src/lib/band-group.test.ts`; `tests/db/public-show-list.test.ts` |
| Setlist: flat rows, runs, song numbers, the compact setlist | `src/lib/data/setlist/` (`forShow`, `runs`, `numbers.ts`, `compact.ts`) | `tests/db/setlist.test.ts`; `tests/db/realistic-archive.test.ts` |
| The Complete view's setlist line: what leaves the line (titles only stay), the numbered notes, the standard medleys, where a "tape cut" mark shows | `src/lib/shows/setlist-line.ts`; `src/lib/data/setlist/standard-medleys.ts`; wording in `src/lib/data/wording/show-page.ts` | `src/lib/shows/setlist-line.test.ts` |
| Which stage talk the Complete view shows: flagged talk only, a whole exchange when one part is flagged, all talk on an interview; a line to the Verbose view when talk is left out (`talkFlagApplies`, `shownTalk`) | `src/lib/shows/stage-talk.ts`; `addTalk` in `src/lib/shows/setlist.ts`; UI `src/components/ui/show/stage-talk.tsx` | `src/lib/shows/stage-talk.test.ts`; `src/lib/shows/setlist.test.ts`; `tests/db/stage-talk-flag.test.ts` |
| The setlist key: the styles a setlist uses and what each means. A style means the same on every show; a fact about one song is a note. A list of cards has one key, above it | `src/lib/shows/setlist-key.ts`; UI `src/components/ui/show/setlist-key.tsx` | `src/lib/shows/setlist-key.test.ts`; `src/components/ui/show/timeline-card.test.tsx` |
| A show has a setlist: a public segment in at least one set; sets with no segment count as no setlist (`hasSetlist`; the same rule as one query for the show list's "A known setlist" switch, `showsWithSetlist` in `src/lib/data/shows/public-list.ts`) | `src/lib/shows/setlist.ts` | `src/lib/shows/setlist.test.ts`; `src/components/ui/show/complete-view.test.tsx` |
| Show list: which shows, from which filters; the kinds of show; the `/shows` address's date span (`parsePeriod`); the pill row, its counts and words. The browser and the server filter by the same rules (`passes`) | `src/lib/data/shows/public-list.ts`; `src/lib/data/public/show-list.ts`; `src/lib/shows/show-kinds.ts`, `src/lib/shows/show-filters.ts`, `src/lib/shows/show-list.ts`, `src/lib/shows/period.ts`; `src/lib/validation/show-list.ts`; UI `src/components/ui/show/pill-bar.tsx`, `src/components/ui/show/filtered-cards.tsx`, `src/components/ui/show/address-filter.ts` | `tests/db/public-show-list.test.ts`; `src/lib/shows/show-kinds.test.ts`; `src/lib/shows/show-filters.test.ts`; `src/lib/shows/period.test.ts`; `src/lib/shows/show-list.test.ts`; `src/components/ui/show/pill-bar.test.tsx`; `src/components/ui/show/filtered-cards.test.tsx`; `tests/e2e/public-show-list.spec.ts` |
| The show list's filters that the server applies: a band or player, a place, a song, "all", an unreadable date. The record each names (`pickedRecords`); the address of a combination (`listFilterHref`); their pills and "no such name" lines. None is dropped without a word | `src/lib/data/shows/public-list-picks.ts`; `src/lib/shows/link-filters.ts`; `listShowCards` in `src/lib/data/public/show-list.ts` | `src/lib/shows/link-filters.test.ts`; `tests/db/public-show-list.test.ts` |
| The names of a "Band or player" button, for the show list and the place list: bands, then people, names that read alike told apart, each with its shows | `whoNames`, `whoNamesWithShows` in `src/lib/data/shows/who-names.ts` | `tests/db/show-list-picks.test.ts`; `tests/db/place-list-filters.test.ts` |
| The show list's pickers (Band or player, Place, Song): which names each offers, each name's count under every other filter, a pick that leaves no show stays, names that read alike told apart; a pick's address. On a record page only its shows count | `src/lib/data/public/show-list-picks.ts`; `pickHref`, `pickOptionsHref` in `src/lib/shows/link-filters.ts`; UI `src/components/ui/show/show-pickers.tsx` | `tests/db/show-list-picks.test.ts`; `src/components/ui/show/pill-bar.test.tsx` |
| The show list's title, breadcrumb and band colour for a combination of filters: "Comfort playing Box Of Rain" (`listHeadingName`, `listTitle`, `listCrumb`, `listThemeGroup`) | `src/lib/shows/list-title.ts` | `src/lib/shows/link-filters.test.ts`; `src/lib/shows/show-filters.test.ts` |
| The Dates picker: the years with shows by decade, one year or two for a range (`pickYear`); a typed year, range, month, day or day of any year (`readTypedDates`). It writes the date addresses; a date with no show cannot be picked | `src/lib/shows/date-picker.ts`; `parseDayOfYear` in `src/lib/data/search/dates.ts`; UI `src/components/ui/show/dates-pill.tsx` | `src/lib/shows/date-picker.test.ts`; `src/components/ui/show/pill-bar.test.tsx`; `src/components/ui/show/filtered-cards.test.tsx`; `src/components/ui/list/filtered-lines.test.tsx` |
| The year in a show's date, as the link back to its year | `src/lib/shows/period.ts` (`yearInDate`) | `src/lib/shows/year-in-date.test.ts` |
| The words of Robert Hunter's two pages: his solo page (a band record) and his person page | `src/lib/data/wording/people.ts` (`HUNTER_SOLO_WORDS`, `isHunterSolo`, `bandTitle`) | `src/lib/data/wording/hunter-pages.test.ts` |
| Hunter on tape: which of the tapes page's three views holds each public show, and which go in "Tapes we know exist" (`tapeViewsOf`). The curator's choice wins over the rule for the two views without a recording. The private reason is never public | `src/lib/shows/tapes-wanted.ts`; `src/lib/data/public/tapes-wanted.ts`; the editor's entry in `src/lib/shows/draft-tape-want.ts`, `src/lib/data/shows/edit-tape-want.ts` | `src/lib/shows/tapes-wanted.test.ts`; `src/lib/shows/draft-tape-want.test.ts`; `src/components/admin/show-editor/tapes-wanted-section.test.tsx`; `tests/db/tapes-wanted.test.ts`; `tests/db/show-tapes-wanted-editor.test.ts` |
| Sources of a show: the citations on the show and on every part of it, public or not (`showCitationCounts`, `showNoSourceWhere`) | `src/lib/data/shows/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| Hunter's journal entries among a show's notes: a note that opens with its bold credit, "**Robert Hunter, … Journal …**" (`splitJournalNotes`). They have their own section | `src/lib/shows/journal-notes.ts` | `src/lib/shows/journal-notes.test.ts` |
| The Complete view's Sources box: its lines, each line's credits and their words (`buildSourcesBox`), a source "via" another. A private source gives only its GDSets page and its citation's public person; a private via nothing. A citation's note or excerpt is never read | `src/lib/shows/sources-box.ts` (`buildSourcesBox`); `src/lib/data/public/show-credits-queries.ts`; `getPublicShowEvidence` in `src/lib/data/public/show.ts`; UI `SourcesBox` in `src/components/ui/show/complete-sections.tsx` | `src/lib/shows/sources-box.test.ts`; `tests/db/show-sources-box.test.ts`; `tests/db/plain-show-page.test.ts`; `tests/e2e/public-show.spec.ts` |
| Sources of a song: the citations on the work and on every part of it, public or not (`workCitationCounts`). A performance's citations count for its show | `src/lib/data/works/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| Admin song list: which works are "Hunter songs", its Shows, "Played by", First and Last, on the same rules as the work's own page | `src/lib/data/entity-lists.ts` (`listEntities`, `workFilterWhere`); `songKindWhere` in `src/lib/data/counting/where.ts`; `workPageSummaries` in `src/lib/data/counting/plays.ts`; `groupWhere` in `src/lib/data/shows/list.ts`; `listFilterOf` in `src/lib/entity-lists.ts` | `tests/db/admin-list-filters.test.ts` |
| Admin people, bands, places and sources lists: each page's columns, in a fixed number of queries (`pageFacts`). Shows is the count of the record's public page; First and Last are years of those shows. A source's date is its own, else its first cited show's | `src/lib/data/entity-lists.ts`; `src/lib/data/entity-facts.ts`; `src/lib/data/sources/list-date.ts`; `src/lib/data/counting/people.ts`, `src/lib/data/counting/shows.ts`; `yearSpan` in `src/lib/data/order/show-index.ts`; `src/lib/people/roles.ts`, `src/lib/data/people/roles.ts`; `src/lib/data/membership/members.ts`; `src/lib/data/text/page-text.ts`; `src/lib/data/sources/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| Show time: the default time a save gives a label with no time (`withDefaultTime`), and the order on a date (save rule 5) | `src/lib/data/shows/show-times.ts` | `tests/db/show-times.test.ts` |
| Same event: the other shows with a show's event name | `src/lib/data/shows/same-event.ts` | `tests/db/same-event.test.ts` |
| More shows (Complete view): the other shows with a page on the same full date, and the place and the band for the two count links (`moreShowIds`) | `src/lib/data/shows/more-shows.ts`; `getMorePublicShows` in `src/lib/data/public/show.ts`; words in `src/lib/data/wording/show-page.ts` (`MORE_SHOWS_WORDS`) | `tests/db/more-shows.test.ts`; `src/components/ui/show/complete-view.test.tsx` |
| Firsts and lasts (Complete view): the only, first and last known play, a rare song, a return after a long gap (`playCounts`, `RARE_PLAYS`, `BUSTOUT_GAP`) | `src/lib/counting/play-marks.ts`; `showStats` in `src/lib/data/counting/plays.ts`; the list in `src/lib/shows/show-stats.ts` | `src/lib/shows/show-stats.test.ts`; `tests/db/show-stats.test.ts` |
| The segment panel: the rows it steps through and opens at; a setlist row's tags and change mark; a work's "Every performance" list, and the performance open beside it in its show's draft | `src/lib/shows/segment-panel.ts`; `rowTags`, `rowMark` in `src/lib/shows/setlist-row.ts`; `src/lib/data/shows/work-performances.ts`; `performanceHref` in `src/lib/admin-index.ts`; `src/components/admin/show-editor/song-performance.tsx`, `src/components/admin/show-editor/draft-host.tsx`; `src/components/admin/ui/chips.tsx` | `src/lib/shows/segment-panel.test.ts`; `src/components/admin/show-editor/segment-panel.test.tsx`; `src/components/admin/work-editor/work-editor.test.tsx`; `tests/db/work-performances.test.ts`; `tests/e2e/admin-segment-panel.spec.ts` |
| New show, new record from a list page | `src/lib/shows/new-show.ts`, `src/lib/records/new-record.ts` | `tests/db/new-show.test.ts`; `tests/db/new-record.test.ts` |
| A new person, place, band or work made in another editor, and its key. One typed name is one new record across a draft | `src/lib/people/new-person.ts`, `src/lib/records/new-records.ts`, `src/lib/records/record-edits.ts`; `keyFor` in `src/lib/data/addresses/slugs.ts` | `tests/db/new-person.test.ts`; `src/lib/shows/draft-recordings.test.ts`; `src/lib/shows/draft-show.test.ts`; `src/lib/lyrics/draft.test.ts`; `src/lib/works/work-edits.test.ts`; `src/lib/places/place-edits.test.ts`; `src/lib/sources/source-edits.test.ts`; `tests/db/work-editor.test.ts`; `tests/db/place-source-editors.test.ts` |
| Show delete and record delete: what goes, what blocks | `src/lib/data/shows/delete-show.ts`, `src/lib/data/compound/record-uses.ts`, `src/lib/data/records/delete-record.ts` | `tests/db/show-delete.test.ts`; `tests/db/record-delete.test.ts` |
| Record merge: what moves, what goes as a twin; a citation's via source that would become its own source goes | `src/lib/data/records/merge-record.ts`, `src/lib/compound/merge-names.ts` | `tests/db/record-merge.test.ts`; `src/lib/compound/merge-names.test.ts` |
| Compound actions: delete with parts, merge, moves, split, join | `src/lib/data/compound/` (`parts.ts`, `expand.ts`), `src/lib/compound/moves.ts` | `tests/db/compound-actions.test.ts` |
| Outside links the public site shows, and how the link check judges an answer (gone, moved, refused, temporary; broken after two failed runs). It changes no link | `src/lib/data/link-check/collect.ts`, `src/lib/link-check/outcome.ts`; the address of an ID: `src/lib/external-address.ts` | `src/lib/link-check/link-check.test.ts`; `tests/db/link-check.test.ts` |
| How a link to another site opens (a new window, on every page) and its hidden words | `src/lib/outside-link.ts` (spread `OUTSIDE_LINK` on the `<a>`); `OUTSIDE_LINK_NOTE` in the wording module | `tests/db/plain-text-pages.test.ts` |
| Rename: the wikilinks that name a record by its old name | `src/lib/data/compound/rename-links.ts` | `tests/db/rename-links.test.ts` |
| Which sources are albums: Hunter's own, the only sources with a page and a slug (`isAlbumKind`) | `src/lib/data/sources/album.ts`; `sourceSlugRefusal` in `src/lib/data/rules/record-rules.ts` | `src/lib/data/sources/album.test.ts`; `tests/db/slugs.test.ts` |
| Which sources are releases (an album, the release of one show, a compilation: `isReleaseKind`), and the releases of a show: each public segment's citation to a public release. The Recordings card names each once, with its listening links; each released song has a numbered note | `src/lib/data/sources/release.ts`; `getPublicShowReleases` in `src/lib/data/public/show-releases.ts`; words in `src/lib/data/wording/show-page.ts` | `src/lib/data/sources/release.test.ts`; `tests/db/show-releases.test.ts` |
| The listening services a reader sees, in order, and the official icon of each service we link to | `src/lib/listening-services.ts`; `src/components/ui/service-icon.tsx` | `src/components/ui/show/complete-view.test.tsx`; `tests/db/show-releases.test.ts` |
| Address: a record's path, what a public path answers, slugs | `src/lib/data/addresses/` (`paths.ts`, `resolve.ts`, `slugs.ts`, `keep-old.ts`, `reslug.ts`); `src/lib/records/slug-edit.ts` | `tests/db/addresses.test.ts`; `tests/db/slugs.test.ts` |
| Wording: how a stored value reads | `src/lib/data/wording/` | `src/lib/data/wording/shows.test.ts`; lint |
| Doubt on a public page: the boxed "?" after a doubtful fact, headings and song titles too | `src/components/ui/uncertain-mark.tsx` | `tests/e2e/public-year-timeline.spec.ts`; `src/components/ui/show/show-header.test.tsx` |
| Labels: what a record is called, the place line, the card; the words a shared work title adds, in a pick list and a slug | `src/lib/data/labels/` | `src/lib/data/labels/labels.test.ts`; `src/lib/data/labels/work-title.test.ts` |
| Every public work with its kind and its writing credits, for a list that tells shared titles apart (`publicWorksWithCredits`): the song list, and the show list's Song picker | `src/lib/data/labels/public-works.ts` | `tests/db/show-list-picks.test.ts`; `tests/db/song-list-filters.test.ts` |
| Labels of repeated items in the admin: named by what each is, never by its row number; "no. 1", "no. 2" only when two read alike. A label holds still while its row is typed in | `src/lib/data/labels/item-label.ts`; `src/components/admin/ui/settled-words.ts`; `memberNames` in `src/lib/bands/band-edits.ts` | `src/lib/data/labels/item-label.test.ts`; `src/components/admin/ui/settled-words.test.tsx`; `src/lib/bands/band-edits.test.ts`; `src/components/admin/no-numbered-labels.test.ts` (refuses a label built from an index) |
| Membership: who is in the lineup, who sang, which instruments a member shows (own, else recorded on the show, else the musician's defaults: `memberInstruments`) | `src/lib/membership/`, `src/lib/data/membership/` | `src/lib/membership/lineup.test.ts`; `tests/db/membership.test.ts` |
| A person's shows | `src/lib/people/appearances.ts` | `tests/db/public-bands.test.ts` |
| Where a person or a band appears, by role: the list card's groups, their rows and counts, the main role and the role line. A row the count leaves out has a tag | `src/lib/people/role-groups.ts`; `src/lib/data/people/role-groups.ts`, `src/lib/data/people/role-rows.ts`; UI `src/components/admin/record-editor/role-list.tsx` | `src/lib/people/role-groups.test.ts`; `tests/db/role-groups.test.ts`; `src/components/admin/person-editor/person-editor.test.tsx`; `src/components/admin/band-editor/band-editor.test.tsx` |
| A record's list card as groups of rows: a group's title, count and at most 200 rows; a show row by its date, place or band, and tag (`foundGroup`, `showLines`) | `src/lib/records/list-card.ts`; `src/lib/data/shows/show-rows.ts`; UI `GroupedList` in `src/components/admin/record-editor/role-list.tsx` | `tests/db/role-groups.test.ts`; `tests/db/place-card.test.ts`; `tests/db/source-card.test.ts` |
| A place's list card: the kind line, the shows there and inside it (`placeShows`, on the places list's rule) and the places inside | `src/lib/data/places/list-card.ts`; `placeShows` in `src/lib/data/counting/shows.ts`; words in `src/lib/data/wording/places.ts` | `tests/db/place-card.test.ts`; `src/components/admin/place-editor/place-editor.test.tsx` |
| A source's list card: the kind line, the number of facts cited, and "Facts it supports", in groups by the kind of record | `src/lib/data/sources/list-card.ts`; words in `src/lib/data/wording/citations.ts` | `tests/db/source-card.test.ts`; `src/components/admin/source-editor/source-editor.test.tsx` |
| Bill lines: how an act relates to Hunter's act | `src/lib/bills/lines.ts`, `src/lib/data/bills/index.ts` | `src/lib/bills/lines.test.ts`; `tests/db/bill-lines.test.ts` |
| Text: Markdown and wikilinks on public pages | `src/lib/data/text/` (`render.ts`, `rewrite.ts`); `src/components/ui/public-text.tsx` | `tests/db/text.test.ts` |
| Search: which records a typed name or date finds, on public pages and in the admin top bar (`adminSearch`) | `src/lib/data/search/` (`matchNames`, `holdsName`, `parseDate`, `adminSearch`); in the browser, `holdsFolded` in `src/lib/fold-name.ts` | `tests/db/search.test.ts` |
| Search: the best match, whose shows the results page lists. A whole public name first; then a word of the shown name starts with the text; then inside a word; then the most shows; then place, band, person, song (`matchRank`, `bestMatch`) | `src/lib/search/best-match.ts` | `src/lib/search/best-match.test.ts` |
| Search: the records found with their totals, each the total of the record's own page, in a fixed number of queries (`foundRecords`); the page's whole read (`readSearchPage`); what a place is and where, beside its name (`placeKindLine`) | `src/lib/data/public/search-records.ts`; `src/lib/data/public/search-shows.ts`; `src/lib/data/counting/spans.ts`; `src/lib/data/wording/places.ts` | `tests/db/search-results.test.ts`; `src/lib/data/wording/places.test.ts` |
| Search: the shows listed. The best match under the page's one filter row (`bestShows`, `searchBar`), an event's, and every public show of a typed date, counted as the date's own page counts them (`dateShows`) | `src/lib/data/public/search-shows.ts`; `src/lib/shows/record-bars.ts`; UI `src/components/ui/show/plain-show-lines.tsx` | `tests/db/search-results.test.ts`; `src/lib/shows/record-bars.test.ts` |
| Search: the look and the words. The records as a table that sorts in the browser only (`FoundTable`); a section's heading with its count and gold rule (`CountHeading`); "20 of 57 found", "See all of 1978" (`foundCount`, `seeAllOf`) | `src/components/ui/search/found-table.tsx`; `src/components/ui/show/count-heading.tsx`; `src/lib/data/wording/search.ts` | `src/public-server/browser/home-search-islands.test.tsx`; `src/components/ui/search/search-results.test.tsx` |
| Lists: query, pages, the address of each view | `src/lib/lists/` | `src/lib/lists/lists.test.ts` |
| Tracking keys: `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid` and `ref` never choose a view; a page ignores them, with no redirect (`isTrackingKey`, `withoutTracking`) | `src/lib/lists/tracking.ts` | `src/lib/lists/tracking.test.ts` |
| Stored show list on the plain public server: the one exception to section 5, only with `PUBLIC_SERVER_STORE_PAGES=on`. Built once, used until the archive changes; never for a signed-in visitor; the page is the same with the store on and off | `src/public-server/stored-parts.ts`; `src/public-server/stored-list.tsx` (`showListPage`); `withStoredHtml` in `src/public-server/server.tsx`; `src/lib/data/changes/last-change.ts`; the setting in `src/public-server/settings.ts` | `src/public-server/settings.test.ts`; `src/public-server/stored-parts.test.ts`; `src/public-server/server.test.ts`; `tests/db/plain-shows-stored-list.test.ts` |
| Admin record steps: a record's previous and next records in the index it was opened from, with the index's address. It reads only what the sort and the search compare | `src/lib/data/index-steps.ts` (`indexSteps`); `shownShowIds` in `src/lib/data/shows/index-order.ts`; `stepHref` in `src/lib/admin-index.ts` | `tests/db/show-index-order.test.ts` (the grid's order for every sort and chip; the reads); `tests/db/admin-list-filters.test.ts`; `src/lib/admin-index.test.ts`; `tests/e2e/admin-record-header.spec.ts` |
| Admin link: the one link of the admin. It never loads its page before the tap, and shows the loading bar until the page is there | `src/components/admin/ui/admin-link.tsx` (`AdminLink`); `src/components/admin/ui/loading-bar.tsx` (`LoadingBar`) | lint (a plain Next.js link is refused in the admin); `src/components/admin/ui/admin-link.test.tsx`; `tests/e2e/admin-show-open.spec.ts` |
| Admin index grid: one frame, grid template, search, chips and sort for every index, with every row and no pager. The grid's state is in the address (`useIndexAddress`, `GridSpec`) | `src/components/admin/index/` (`IndexGrid`, `FilterChips`, `GridSearch`); `src/lib/lists/grid.ts`, `src/lib/shows/index-grid.ts`, `src/lib/entity-grid.ts`; `src/components/admin/catalogue/catalogue-frame.tsx` | `src/components/admin/index/index-grid.test.tsx`; `src/components/admin/index/filter-chips.test.tsx`; `src/lib/lists/grid.test.ts`; `src/components/admin/show-list/shows-index.test.tsx`; `src/components/admin/catalogue/songs-index.test.tsx`; `src/components/admin/catalogue/entity-index.test.tsx`; `tests/db/admin-list-filters.test.ts`; `tests/db/admin-index-load.test.ts`; `tests/e2e/admin-indexes.spec.ts` |
| Admin record header: type, name, band stripe, Back, previous and next, the one ⋯ menu | `src/components/admin/ui/record-shell.tsx`; `src/components/admin/ui/record-header.tsx` (`recordMenuItems`, `RecordHeader`) | `src/components/admin/ui/record-header.test.tsx`; `src/components/admin/record-editor/editor-form.test.tsx`; `src/components/admin/lyrics-editor/lyrics-editor.test.tsx`; `tests/e2e/admin-record-header.spec.ts` |
| Admin record shell: a list card and a detail panel. A show and a lyric page use `RecordShell` directly; the other records go through `RecordFrame` | `src/components/admin/ui/record-shell.tsx`; `src/components/admin/record-editor/record-frame.tsx`; `src/components/admin/show-editor/show-editor.tsx`; `src/components/admin/save-bar.tsx`; the show's bill line in `src/lib/bills/lines.ts` | `src/components/admin/record-editor/editor-form.test.tsx`; `src/components/admin/work-editor/work-editor.test.tsx`; `src/components/admin/show-editor/show-editor.test.tsx`; `src/lib/bills/lines.test.ts`; `src/lib/data/wording/shows.test.ts`; `tests/e2e/admin-record-shell.spec.ts` |
| The show list's rows and headings: which shows share a row (`rollUp`, never across a month), lines or columns (`rollLayout`), what a filter leaves (`rollUpStyle`); months inside one year, else years (`listHeadings`), each counting the shows left | `src/lib/shows/roll-up.ts`; `listHeadings`, `hiddenCardsStyle` in `src/lib/shows/show-filters.ts`; words in `src/lib/data/wording/shows.ts`; UI `src/components/ui/show/show-line.tsx`, `src/components/ui/show/show-line-list.tsx` | `src/lib/shows/roll-up.test.ts`; `src/components/ui/show/show-line.test.tsx`; `tests/db/shows-cards-unchanged.test.ts` |
| Show cards of a list: one card for the home page, built from the show page's own sets and lines (`buildShowSets`); the show list's row draws the same setlist (`cardSetlist`) | `src/lib/data/public/cards.ts`, `src/lib/data/public/card-sets.ts`, `src/lib/data/public/show-sets.ts`; UI `src/components/ui/show/timeline-card.tsx` | `tests/db/home.test.ts`; `tests/db/show-cards.test.ts`; `src/components/ui/show/timeline-card.test.tsx`; `tests/e2e/public-year-timeline.spec.ts` |
| Timeline cards: a page that draws `TimelineCard` alone reads only what the card draws, in a fixed number of flat SQL queries; a list of dates reads the shows alone. No rule is decided here: visibility, counting and the show page's builders decide | `src/lib/data/cards/` (`getTimelineCards`, `readShowDates`; queries in `queries.ts`) | `tests/db/timeline-cards.test.ts`; `tests/db/year-timeline.test.ts`; `tests/db/shows-cards-unchanged.test.ts` |
| Record page frame: the tinted header (`PageHero`) with the key facts in one row, sections as wide as their content, the foot "Written about". No standing text: the summary is only in the metadata and the Markdown copy. Search uses the same header | `src/components/ui/record/record-page.tsx`; `src/components/ui/record/page-hero.tsx`; `src/components/ui/record/fact-tiles.tsx`; `src/components/ui/record/written-about.tsx` | `expectNoStandingText` in `tests/support/plain-record-pages.ts`; `src/components/ui/list-headers.test.tsx`; `tests/e2e/public-bands.spec.ts` |
| A list page's key facts by the list's own rule (`listFacts`): shows, setlists, recordings, years; songs; venues, towns, countries; bands' solo, with a band, guest (`bandListFacts`). The show list's header for every filter (`showListHeading`). The one-row list header (`ListHeader`) | `listFacts`, `bandListFacts` in `src/lib/shows/show-filters.ts`; `src/lib/data/public/list-facts.ts`; `src/components/ui/list/list-facts.tsx`, `list-header.tsx`, `list-hero.tsx`; labels `LIST_FACT_LABELS` in `src/lib/data/wording/lists.ts` | `src/components/ui/list-headers.test.tsx`; `src/components/ui/show/list-hero-follows.test.tsx` |
| The size rule of the Song, Place and band pages: `none`, `one` (the entry in full), `few` (2 to 5, the shows with their setlists), `many` (6 or more: key facts, tabs, filter row too). Not for person pages (`entrySize`) | `src/lib/records/entry-size.ts`; the one-entry block `src/components/ui/record/feature-block.tsx` | `src/lib/records/entry-size.test.ts`; `src/components/ui/record/feature-block.test.tsx` |
| A record page on the plain public server: one route for every kind (`recordPageRoute`). Any address or query key it does not draw goes to Next.js | `src/public-server/record-route.tsx` | `tests/db/plain-song-pages.test.ts`; `tests/db/plain-place-pages.test.ts`; `tests/db/plain-people-band-pages.test.ts` |
| The place list and the place page, the same on both servers | `src/components/ui/place/places-page.tsx`, `src/components/ui/place/place-page.tsx`; `src/public-server/place-routes.tsx` | `tests/db/plain-place-pages.test.ts`; `src/public-server/browser/place-islands.test.tsx` |
| The place page by its size (`placeTabbed`): from six shows the key facts (a town's count its venues, `showsByVenue`) and the two tabs; fewer, the shows with their setlists. Another name is a header line; a show under it says "as …" (`venueAside`) | `src/components/ui/place/place-sections.tsx`; `src/lib/data/wording/places.ts` | `src/components/ui/place/place-sections.test.tsx`; `tests/db/plain-place-pages.test.ts` |
| A town's, region's or country's Shows tab: the filter row over the list of dates; plain venue links with no script (`FilteredDates`) | `src/components/ui/place/place-sections.tsx`; UI `src/components/ui/list/full-setlists.tsx` | `src/components/ui/place/place-sections.test.tsx`; `tests/db/plain-place-pages.test.ts`; `tests/e2e/public-places.spec.ts` |
| The venues inside a town, region or country (`showsByVenue`): each once with its listed shows, a room counted in its outermost building, no town among them; for the key fact, the Venue button and the plain links. `/places` lists each room apart | `src/lib/places/venues.ts` | `src/lib/places/venues.test.ts`; `tests/db/record-filters.test.ts` |
| A record page's filter row (`FilterBar`; a song page's `songBar`, on both tabs): its controls, its addresses, the filters it reads (`barQuery`). The server keeps the record's own shows that pass (`listedShowsOf`; a song's are its page's rows); the header keeps the totals | `src/lib/shows/record-bars.ts`; `src/lib/data/public/record-shows.ts`; UI `src/components/ui/show/filter-row.tsx`, `src/components/ui/list/filtered-lines.tsx` | `src/lib/shows/record-bars.test.ts`; `tests/db/record-filters.test.ts` |
| Notes and narrow sections before the list of a song or place page (`RecordSections`) | `src/components/ui/record/record-sections.tsx` | `tests/db/plain-song-pages.test.ts`; `tests/db/plain-place-pages.test.ts` |
| The person page, the band list and the band page, the same on both servers | `src/components/ui/person/person-page.tsx`, `src/components/ui/person/person-show-table.tsx`; `src/components/ui/band/bands-page.tsx`, `src/components/ui/band/band-page.tsx`; `src/public-server/person-routes.tsx`, `src/public-server/band-routes.tsx` | `tests/db/plain-people-band-pages.test.ts`; `src/public-server/browser/person-islands.test.tsx` |
| A band, place or song page's two tabs (`ViewTabs`), each at its own address: "Shows" ("Performances" on a song page; the list of dates) and "Full setlists" (`?view=setlists`, canonical the record's page) with the filter row (`bandViewOf`) | `src/lib/bands/band-views.ts`; `src/components/ui/record/view-tabs.tsx`; `src/components/ui/band/band-shows.tsx`; `src/components/ui/list/full-setlists.tsx`, `src/components/ui/list/filtered-lines.tsx`; the shows and their facts `readListedShows`, `flagsOfDates`, `flagsOfShowIds` in `src/lib/data/public/chosen-shows.ts` (a list of dates reads no setlist) | `tests/db/plain-people-band-pages.test.ts`; `tests/db/plain-place-pages.test.ts`; `src/components/ui/band/band-page.test.tsx`; `src/components/ui/song/performances.test.tsx` |
| The list of dates of a band, place or song page: entries of shows in a row at one venue (`dateEntries`), years with few shows under one heading (`dateYears`), marks left of the date, one date column width; a song's gaps (`DateNote`) | `src/lib/shows/date-entries.ts`; UI `src/components/ui/list/date-list.tsx`; `date-entry` in `src/app/globals.css` | `src/lib/shows/date-entries.test.ts`; `src/components/ui/song/performances.test.tsx`; `tests/e2e/public-bands.spec.ts` |
| A venue's list of dates, by band with the dates across (`VenueDateList`), each with the words for its kind, status and doubtful place; the filter row hides dates of a list in place (`dateSections`) | UI `src/components/ui/list/date-list.tsx`; `kindAndStatus` in `src/components/ui/show/show-line.tsx`; `band-dates` in `src/app/globals.css` | `src/components/ui/place/place-sections.test.tsx`; `src/components/ui/list/date-list.test.tsx` |
| The text pages (about, credits, contact, guides, the shows that weren't, gone), the same on both servers | `src/components/ui/text-pages/`; `src/public-server/text-routes.tsx` | `tests/db/plain-text-pages.test.ts` |
| The tapes page at `/tapes`, the same on both servers: three views as tabs, each at its own address (`tapesViewOf`). Its introduction is the guide page `tapes-wanted`; "No setlist or recording" is not indexed | `src/components/ui/text-pages/tapes-page.tsx`; `src/lib/data/wording/tapes-wanted.ts`; `src/public-server/text-routes.tsx` | `tests/db/plain-tapes-page.test.ts`; `src/lib/data/wording/tapes-wanted.test.ts` |
| The links a reader sees of a recording, on the show page and the tapes page; a show's public recordings with their type, taper and links (`publicRecordingLinks`, `publicRecordingsOfShows`) | `src/lib/data/public/recording-links.ts`; UI `src/components/ui/recording-parts.tsx` | `tests/db/tapes-wanted.test.ts`; `src/lib/recordings/archive-links.test.ts` |
| Whether a page counts its visits with Umami, and the script tag. Public frame only, never admin or the 404 page; page views carry no query string | `src/lib/traffic-count.ts`; `src/components/ui/traffic-script.tsx` | `src/lib/traffic-count.test.tsx` |
| The `search` event of the public search: the words, found or not, how. One search counts once, also when its filter row opens the page again (`isSameSearchAgain`); sends only with the script and no "do not track" | `src/lib/search-event.ts` | `src/lib/search-event.test.tsx` |
| The home page and the search page, the same on both servers. The home page's welcome is the guide page `home`, or `HOME_WELCOME` when it has no public text. Its "Recently updated" reads Recent updates' rows, one per show (`readRecentlyUpdated`) | `src/components/ui/home/home-page.tsx`; `src/lib/data/public/recent-updates.ts`; `src/components/ui/search/search-page.tsx`; `src/public-server/home-routes.tsx` | `tests/db/plain-home-search.test.ts`; `src/public-server/browser/home-search-islands.test.tsx` |
| The featured cards of the home page and Explore: the Field Guide's eras from its own chapters, Hunter on tape's counts from the tapes page's read (`readTapesCounts`). A card is hidden when its page is not public. Their words are in one file | `src/lib/data/public/featured.ts`; `src/lib/guide-pages/field-guide.ts`; `src/lib/data/wording/explore.ts`; UI `src/components/ui/explore/featured-cards.tsx`, `src/components/ui/text-pages/explore-page.tsx` | `tests/db/home.test.ts`; `tests/db/plain-explore-page.test.ts` |
| The song list and the song page, the same on both servers | `src/components/ui/song/songs-page.tsx`, `src/components/ui/song/song-page.tsx`; `src/public-server/song-routes.tsx` | `tests/db/plain-song-pages.test.ts`; `src/public-server/browser/song-islands.test.tsx` |
| The song page by its size: one, the feature block; a few, its setlists; many, key facts of the counted performances, two tabs and the filter row, with a line for the other rows (`performancesCountNote`). Its setlists mark the song (`songPageMarkStyle`) | `src/components/ui/song/performances.tsx`; `songBar` in `src/lib/shows/record-bars.ts` | `src/components/ui/song/performances.test.tsx`; `tests/db/plain-song-pages.test.ts` |
| The show page, the same on both servers. The plain server draws the Complete and the Verbose view and leaves the rest to Next.js (`plainShowView`) | `src/components/ui/show/show-page.tsx` (`ShowArticle`, `showPageMetadata`); `src/public-server/show-route.tsx` | `tests/db/plain-show-page.test.ts` |
| The date addresses, `/shows/<period>`: the one show list with only the period's shows showing, the same on both servers. Only a plain year is indexed; another way to write a period answers one 301 | `src/components/ui/show/shows-page.tsx` (`ShowsBody`, `showsPageMetadata`, `PeriodCrumbs`); `src/public-server/period-route.tsx`; `src/lib/data/addresses/resolve.ts` | `tests/db/plain-period-page.test.ts`; `tests/db/addresses.test.ts` |
| The shows page: its metadata and header, the same on both servers. Both draw every show's row and hide those that a pill leaves out; with a song, place or name, only its shows. The plain server draws every filter (`drawsQuery`) | `src/components/ui/show/shows-page.tsx` (`showsPageMetadata`, `ShowCards`, `ShowsBody`); `src/components/ui/show/filtered-cards.tsx`; `hiddenCardsStyle` in `src/lib/shows/show-filters.ts`; `listEveryShowCard`, `listShowCards` in `src/lib/data/public/show-list.ts`; `src/public-server/shows-route.tsx` | `tests/db/plain-shows-page.test.ts`; `src/components/ui/show/filtered-cards.test.tsx` |
| Islands: a client component that a public page needs in the browser is marked once with `island(kind, Component)`, with plain JSON props. Content (cards, setlists) stays server HTML outside it. A page with no island sends no React | `src/components/ui/island.ts`; `src/public-server/stubs/island.tsx`; `src/public-server/browser/` (`hydrateIslands`; one entry per kind in `src/public-server/browser/islands/`); `src/public-server/island-files.ts`; `scripts/public-server/build.ts` | `src/public-server/browser/island-start.test.tsx`; `src/public-server/island-preload.test.tsx`; `src/public-server/island-files.test.ts`; `tests/db/plain-period-page.test.ts`; `tests/db/plain-show-page.test.ts` |
| The loading bar of the plain public server: one small script shows it from a tap on a link to the next page. It never stops or changes the move | `src/public-server/browser/loading-bar.ts` (`startsPageLoad`, `watchLinks`); entry `loading-bar-start.ts`; linked in `src/public-server/plain-document.tsx` | `src/public-server/browser/loading-bar.test.tsx` |
| The viewer's role on a public page (HSA-419, HSA-619): one `/api/viewer` request per page path, shared by every part that needs it | `src/components/ui/use-viewer-role.ts` (`useViewerRole`, `viewerRole`) | `src/public-server/browser/curator-islands.test.tsx` |
| The router parts of an island: the address's query and path, going to another page, reading the page again. An island imports these, never `next/navigation` | `src/components/ui/page-address.ts`; browser version `src/public-server/browser/page-address.ts` | `src/public-server/browser/island-start.test.tsx`; `src/public-server/browser/song-islands.test.tsx`; `src/components/ui/show/filtered-cards.test.tsx` |
| The fields of an address as a page's `searchParams` (`paramsOf`): every key with all its values | `src/lib/lists/query.ts` | `tests/db/plain-period-page.test.ts`; `src/components/ui/show/filtered-cards.test.tsx` |
| Guide pages in the admin: the list, a new page, the editor. A save is one update with only the changed fields; the import rules page never sends its public mark | `src/lib/guide-pages/edits.ts`; `src/lib/data/guide-pages.ts`, `src/lib/data/guide-page-create.ts`; UI `src/components/admin/guide-page-editor.tsx`, `src/components/admin/new-guide-page-form.tsx` | `src/lib/guide-pages/edits.test.ts`; `tests/db/guide-page-editor.test.ts` |
| A guide's blocks and its textbook layout: a fenced `listen` or `deeper` block in the text (`parseGuide`), the public records they name, the layout, the editor's buttons. The body text is the heading serif, only here. No player | `src/lib/guide-pages/blocks.ts`; `src/lib/data/public/guide-blocks.ts`; `src/components/ui/guide/textbook-guide.tsx`; `src/components/admin/guide-block-tools.tsx` | `src/lib/guide-pages/blocks.test.ts`; `tests/db/guide-blocks.test.ts`; `src/components/admin/guide-block-tools.test.tsx` |
| Where a reader can hear a release or an album: the services shown, their order, and someone else's YouTube upload when no service has it (an icon, like a service's) | `src/lib/data/sources/listening.ts`; `src/lib/listening-services.ts`; `src/components/ui/service-icon.tsx` | `tests/db/show-releases.test.ts`; `tests/db/guide-blocks.test.ts` |
| Pages with real content: the menu and the sitemap | `src/lib/data/menu/index.ts` | `tests/db/menu.test.ts` |
| Page metadata and structured data | `src/lib/seo/page-metadata.ts`, `src/lib/json-ld.ts`, `src/components/ui/json-ld-blocks.tsx` | `src/lib/seo/page-metadata.test.ts`; `src/lib/json-ld.test.ts` |
| The site's one citation form (`"Title." StillUnsung. address. Accessed December 27, 2026.`) with the day the reader opened the page: the "Cite this page" block, its Copy button, the markdown copies, the credits example | `src/lib/cite.ts` (`siteCitation`); UI `src/components/ui/cite-line.tsx`, `src/components/ui/cite-copy-button.tsx`; `src/lib/markdown/copy-ends.ts` | `src/lib/cite.test.ts`; `src/components/ui/cite-copy-button.test.tsx`; `tests/e2e/public-show.spec.ts` |
| Markdown copies and `llms.txt`: a show's copy holds what the Complete view shows, a song's what its page shows, each ending with the license and the address to cite. Not in the sitemap: `noindex`, canonical `Link` header | `src/lib/markdown/`; `getCompleteSetlist` in `src/lib/data/public/show-complete.ts`; `src/lib/data/public/markdown-copies.ts`; `src/public-server/markdown-routes.ts` | `src/lib/markdown/markdown-copy.test.ts`; `tests/db/plain-markdown-copies.test.ts` |
| Public records: one read per kind, once per request | `src/lib/data/public/` | `tests/db/membership.test.ts` |
| Save rules: each rule once, which records break it | `src/lib/data/rules/index.ts` (`SAVE_RULES`, `checkRules`, `ruleReport`) | `tests/db/save-rules.test.ts` |
| Vocal entries: the same person, role and part twice is refused (save rule 37), and the same default singer twice on a work (rule 38); any number of leads is allowed | `src/lib/data/rules/vocal-rules.ts` (`duplicateVocals`, `duplicateWorkSingers`, `sameVocalEntry`) | `tests/db/save-rules.test.ts`; `src/lib/shows/draft-vocals.test.ts` |
| A source's content row names a version of its own work, or none (save rule 39) | `src/lib/data/rules/work-rules.ts` (`contentVersionWork`) | `tests/db/save-rules.test.ts` |
| Citation aspects and citing one fact; a citation's via source: only with a source, never that source (two database checks, in plain words in `database-words.ts`) | `src/lib/citations/aspects.ts`, `src/lib/citations/cite.ts`; `src/lib/data/rules/database-words.ts` | `src/lib/citations/aspects.test.ts`; `src/lib/citations/cite.test.ts`; `tests/db/citation-via.test.ts` |
| One cite form on every record, and one builder of a record's notes, mentions, citations and outside IDs (`panelChanges`). No admin form asks for an ID | `src/components/admin/citations/cite-form.tsx`, `src/components/admin/record-editor/record-cite.tsx`; `src/lib/records/record-panel.ts` (`panelChanges`), `src/lib/records/record-edits.ts`; `src/lib/recordings/show-date-query.ts`, `src/lib/data/recording-search.ts` | `src/components/admin/record-editor/record-cite.test.tsx`; `src/lib/records/record-edits.test.ts`; `src/components/admin/no-typed-ids.test.ts` |
| The shared save: preview, apply, undo | `src/lib/data/changes/` (`write-edits.ts`, `preview.ts`, `apply.ts`, `undo-items.ts`, `admin-save.ts`) | `tests/db/admin-save.test.ts`; `tests/db/undo.test.ts` |
| Hunter's key never changes or moves | `src/lib/people/hunter.ts`; `checkHunterKey` in `src/lib/data/changes/write-edits.ts` | `tests/db/person-band-editors.test.ts` |
| Change lines and the detail of a change by ID (the readout of the Changes page, from one mapping: `withReadouts`), show history. A range of days is in UTC | `src/lib/data/changes/recent.ts`, `src/lib/data/changes/list.ts`, `src/lib/changes/line-text.ts`, `src/lib/dates/utc-day.ts`; `src/lib/data/shows/edit-history.ts` | `tests/db/mcp-find-and-list.test.ts`; `tests/db/admin-save.test.ts`; `src/lib/changes/line-text.test.ts`; `src/lib/dates/utc-day.test.ts`; `tests/db/show-history.test.ts` |
| Recent updates: the public facts a change made, by type (five listed, five counted), with their show and line. Stored in the same save; an undo removes them; the type decides, never the changeset's public mark. A deleted record is judged by its delete item | `src/lib/data/updates/` (`eventsOf`, `recordUpdates`, `fillRecentUpdates`); `isNeverPublicField`; lines in `src/lib/data/wording/updates.ts`; `MADE_AFTER_IMPORT` in `src/lib/data/changes/added.ts`; `scripts/fill-recent-updates.ts` | `tests/db/recent-updates.test.ts`; `src/lib/data/wording/updates.test.ts` |
| The Recent updates feed: one entry per finished US Eastern day with a change of the five listed types, newest 30, ID from the date. It reuses the page's check and grouping; the plain server sends it to Next.js | `src/lib/updates/updates-feed.ts`; `src/lib/data/public/updates-feed.ts`; `publicUpdatesOf`; `buildFeed` | `src/lib/updates/updates-feed.test.ts`; `tests/db/updates-feed.test.ts` |
| The Recent updates page: its types in order (five list their shows, five a count), its two filters in the address, and the stored rows a reader sees now: none whose show or named record is private now. The same on both servers | `src/lib/updates/updates-view.ts`; `rowsPublicNow` in `src/lib/data/updates/public-now.ts`; `src/lib/data/public/recent-updates.ts`; words in `src/lib/data/wording/updates.ts`; `src/components/ui/text-pages/updates-page.tsx`; `UPDATES_ROUTE` in `src/public-server/text-routes.tsx` | `src/lib/updates/updates-view.test.ts`; `src/lib/data/wording/updates.test.ts`; `tests/db/plain-updates-page.test.ts`; `tests/e2e/public-updates.spec.ts` |
| What waits for the admin (the Changes count on the top bar's menu) | `src/lib/data/admin-counts/index.ts` | `tests/db/admin-counts.test.ts` |
| Server drafts and the review step | `src/lib/data/drafts/index.ts`; `src/components/admin/drafts/` | `tests/db/review-step.test.ts`; `tests/db/proposal-copy.test.ts` |
| One draft for a show and its lyric pages | `src/lib/drafts/joined.ts` | `src/lib/drafts/joined.test.ts` |
| Editor panel: notes, citations, outside IDs, page text | `src/lib/records/panel-edits.ts`, `src/lib/data/records/panel.ts` | `tests/db/editor-mcp-sync.test.ts` |
| Editor reads: one read of a record, with its `rev` | `src/lib/data/works/edit.ts`, `src/lib/data/people/edit.ts`, `src/lib/data/bands/edit.ts`, `src/lib/data/places/edit.ts`, `src/lib/data/sources/edit.ts`, `src/lib/data/shows/edit.ts` | `tests/db/work-editor.test.ts`; `tests/db/show-editor.test.ts` |
| Work on a source: one `SourceWork` row from either editor | `src/lib/sources/source-work-values.ts` | `src/lib/works/work-edits.test.ts` |
| Lyrics read: a work's lyric state, which rows use a record | `src/lib/data/lyrics/read.ts`, `src/lib/data/lyrics/uses.ts` | `tests/db/mcp-lyrics.test.ts` |
| Lyric page draft, passage labels, promotion, rendition to variant | `src/lib/lyrics/`; builders in `src/lib/data/compound/lyrics.ts` | `tests/db/lyrics-editor.test.ts`; `tests/db/promote-variants.test.ts`; `tests/db/rendition-to-variant.test.ts` |
| Recording import: which archive item is which recording of which show | `scripts/recordings/import-plan.ts` (`planRecordings`) | `scripts/recordings/import-plan.test.ts`; `tests/db/import-recordings.test.ts` |
| A recording's link labels, and its Live Music Archive, etree, Vimeo and YouTube IDs in its Details | `src/lib/recordings/archive-links.ts`, `src/lib/recordings/recording-ids.ts` | `src/lib/recordings/archive-links.test.ts`; `src/lib/recordings/recording-ids.test.ts`; `tests/e2e/admin-show-fixes.spec.ts` |
| Source of truth: a marked database is never emptied by the import | `src/lib/data/source-of-truth/marker.ts` | `tests/db/source-of-truth.test.ts` |
| How sure: the four levels and their one wording ("Not known"); the fact line, with the how-sure word and its keyboard menu | `src/lib/certainty.ts`; `src/components/admin/ui/fact-line.tsx` | `src/lib/certainty.test.ts`; `src/components/admin/ui/fact-line.test.tsx` |
| Colour roles of the admin: gold for Save only, one colour for each state, one heading tint for each kind of information; the sizes of buttons, fields and chips | tokens in `src/app/globals.css`; `src/lib/colour-roles.ts` (`STATE_ROLES`, `KIND_ROLES`); classes in `src/components/admin/ui/styles.ts` | `src/app/colour-roles.test.ts`; `src/components/admin/design-gallery.test.tsx` |
| Citing in the right panel: the one way the cite form opens. The form takes the panel's place, never a popover; the source in hand and its bar | `src/components/admin/citations/cite-panel.tsx`, `src/components/admin/citations/cite-mark.tsx`, `src/components/admin/citations/source-in-hand.tsx` | `src/components/admin/citations/cite-panel.test.tsx`; `src/components/admin/place-editor/place-editor.test.tsx`; `tests/db/place-source-editors.test.ts` |
| The one record picker, with its lately picked records and "+ New". No `<select>` picks a record by name | `src/components/admin/record-picker.tsx`, `src/components/admin/recording-picker.tsx`, `src/components/admin/ui/choice-picker.tsx`, `src/components/admin/ui/picker-line.tsx`, `src/components/admin/ui/recent-picks.ts` | `src/components/admin/record-picker.test.tsx`; `src/components/admin/ui/choice-picker.test.tsx`; `src/components/admin/ui/recent-picks.test.ts` |
| The one row pattern of a list in a record: the summary opens the fields in place, one ⋯ menu, drag handle and ↑ ↓ in an ordered list, a mark on a changed row | `src/components/admin/ui/list-row.tsx` (`RowList`, `ListRow`); the add button is `ListButton` in `src/components/admin/record-editor/controls.tsx` | `src/components/admin/ui/list-row.test.tsx` |
| Admin modal | `src/components/admin/ui/modal.tsx` | `tests/e2e/admin-modal.spec.ts` |
| Close button of every pop-up box: place, size and label | `src/components/admin/ui/close-button.tsx` | `src/components/admin/ui/close-button.test.tsx` |
| The way out of every add or edit box: Cancel and an × side by side (`CancelClose`), which close the box without saving and drop what it added | `src/components/admin/ui/cancel-close.tsx`; `src/components/admin/ui/picker-line.tsx`; `src/components/admin/ui/list-row.tsx`; `src/components/admin/ui/added-rows.ts` | `src/components/admin/ui/list-row.test.tsx`; `src/components/admin/record-picker.test.tsx` |
| The text editor of page text and notes, its toolbar and `[[` suggestions, the check of links that match no record, the Public/Private switch | `src/components/admin/ui/text-editor.tsx`, `src/components/admin/ui/visibility-switch.tsx`; `src/lib/records/wikilink-text.ts`, `src/lib/records/text-marks.ts`; `src/components/admin/record-editor/panel-text.tsx`; `src/lib/data/text/suggest.ts`, `src/lib/data/text/render.ts` | `src/components/admin/ui/text-editor.test.tsx`; `src/lib/records/wikilink-text.test.ts`; `src/lib/records/text-marks.test.ts`; `src/components/admin/person-editor/person-editor.test.tsx`; `tests/db/text-links.test.ts` |
| What leaves the site in an error report or a log line: error type, first message line, stack frames. No request, user, cookie, header, body, query string, local variable or record text. Reporting is off with no key | `src/lib/reporting/` (`scrub.ts`, `options.ts`, `limit.ts`, `log.ts`, `unexpected.ts`, `server.ts`, `browser.ts`, `lazy-browser.ts`) | `src/lib/reporting/reporting.test.ts`; `src/lib/reporting/browser-reporting.test.tsx`; `src/lib/reporting/lazy-browser.test.ts` |

## 1. Where code goes

| Folder | What goes there |
|---|---|
| `src/app/` | Routes only: pages, layouts, route handlers, Server Actions. Keep them thin. |
| `src/lib/data/` | The data access layer: every Prisma read and write. |
| `src/lib/validation/` | Zod schemas for input, shared by forms, Server Actions and API routes. |
| `src/lib/` (other files) | Shared helpers and pure rules. |
| `src/components/ui/` | Shared UI components, for public pages and admin. |
| `src/components/admin/` | Admin-only components. |
| `src/public-server/` | The plain public server (HSA-602): it draws public pages as complete HTML with the same components and reads, and hands every other request to Next.js. Its stand-ins for Next-only imports are in `stubs/`; the islands' browser code is in `browser/` (HSA-606). Built by `npm run build:public`. |
| `tests/e2e/`, `tests/db/`, `tests/support/` | Browser tests, database tests, shared test helpers. |

- Unit tests sit next to their source as `*.test.ts`. Test layers and data: [TESTING.md](TESTING.md).
- File names are kebab-case; components export PascalCase names. (build: file names; review: R3)
- Import with the `@/` alias, never more than one `../`. (build)
- App code never imports from Prisma. Only `src/lib/data/` and `src/lib/db.ts` do. Seeds,
  `tests/db/` and scripts may. (build)

## 2. Server components, Server Actions and API routes

| Need | Use |
|---|---|
| Show data on a page | A server component that calls the data layer. Never `fetch` our own API. |
| Change data from the admin | A Server Action, through `defineAction`. |
| Data for another program | An API route under `/api/v1/`, through `defineRoute`. |
| Operations, or a public page's small browser read | An unversioned route under `/api/`. It never answers 401: behind staging's password a 401 makes the browser ask again. |

- Components are server components. Add `"use client"` only to the small leaf that needs the
  browser. (review: R3)
- Never pass a whole database row to a client component; pass the fields it shows. (review: R3)
- The admin has no JSON API. Its forms call Server Actions. (review: R3)
- A route for other programs is under `/api/v1/`. Inside a version, only add. A breaking change
  goes to a new version; keep the old one while anything calls it. (review: R6)
- Operations routes have no version. The deploy reads their shape. (test)

## 3. Input validation and errors

- Validate all input with Zod at the edge. Put a schema that a form and an action share in
  `src/lib/validation/`. (review: R4)
- Parse IDs with `parseId` or `idSchema` (`src/lib/ids.ts`), never `Number()` or `parseInt()`.
  A bad ID in a path is a 404; in a body or form, a 400. (review: R4)
- Every API route and Server Action reports errors in one shape, from `src/lib/errors.ts`:
  `{ error: { code, message, fields? } }`, with the codes `invalid_input` (400), `unauthorized`
  (401), `forbidden` (403), `not_found` (404), `conflict` (409), `rate_limited` (429) and
  `internal` (500). (test: `src/lib/errors.test.ts`)
- Throw `AppError(code, message?)` for an expected failure, with fixed, safe text. (review: R5)
- Only the data layer sees a Prisma error, and it maps the error to a code. (build; review: R5)
- An edit conflict has one mechanism: the record's `rev`. The shared save writes only if every
  `rev` still matches; otherwise it writes nothing and returns both versions. (test:
  `tests/db/admin-save.test.ts`)
- Never send an error message, a Prisma error, SQL or a stack trace to the client. (test)

## 4. Shared patterns

- **`defineAction`** (`src/lib/actions.ts`) wraps every admin mutation: role, validation, the
  call, the result shape. (test: `src/lib/actions.test.ts`; review: R5)
- **`defineRoute`** (`src/lib/api.ts`) wraps every API route: input, role, `Cache-Control`,
  errors. (review: R5)
- **Place roll-up.** Every count or list of a place's shows includes the places inside it, at
  any depth. Use the place module; never recursive SQL, never `_count.shows` on a place alone.
  (test: `tests/db/agreement.test.ts`)
- **Partial dates** (`src/lib/partial-date.ts`). Never fill a missing month or day in a stored or
  shown date. (test: `src/lib/partial-date.test.ts`; review: R7)
- **Dates in a grid or list** read `yyyy-mm-dd` as far as known (`listDateText`), never the date
  as written; words only when the year is not known. (test: `src/lib/data/wording/shows.test.ts`)
- **Show order.** One order for every show, in `src/lib/data/order/`. No ordinal is stored, and a
  show's place in the index is never shown. (build; test: `tests/db/show-order.test.ts`)
- **Name sort.** Every list of names sorts with the order module. Prisma never sorts by a name.
  (build; test: `src/lib/order/names.test.ts`)
- **Slugs.** Only `slugFor` makes a slug, and `slugify` removes punctuation (`idiots-delight`).
  When works share a title, Hunter's song keeps the bare slug and the others add words from
  `sharedTitleSlugWords` (`talkin-blues-melton`, `eagle-mall-suite`); a credit edit sets the slug
  again. Hunter's work may take the bare title back from a sharer. A shared title never takes a
  number: on a tie the save refuses and the curator types the slug. A curator or an agent may
  type the slug of a work, person, place, band or album, never a show's; the shared save checks
  its form and that it is free. A record gets a slug only when it has, or will have, a page on the
  site: of the sources, only an album (`isAlbumKind`). Cite any other source by its own web address. Public pages read the stored slug. A changed slug keeps the old
  address, which answers with one 301. (test: `src/lib/data/addresses/slugs.test.ts`,
  `tests/db/slugs.test.ts`; review: R7)
- **Three-state booleans.** `null` means "not known". Store a nullable column with no default.
  Edit with Yes, No and Not known, never a checkbox. Never coerce `null` (`?? false`, `!!`,
  `Boolean()`). (review: R7)

## 5. No page caching

- No page is cached. Every page reads the database on each request, inside its budget. Never
  wrap a data read in `"use cache"`; fix a slow query instead. (review: R1)
- One exception (plan log, 2026-12-20): the plain public server stores one built show list (the
  cards' data and HTML), shared by `/shows` and every date address, and uses it until a save
  changes the archive. Each request still draws its own page around the list. Nothing else is
  stored, and a signed-in visitor never gets a stored list. See *Stored show list* in the
  catalogue. (test: `tests/db/plain-shows-stored-list.test.ts`)
- Within one request, a whole-archive pass is read once through React `cache`. (speed check;
  review: R9)
- No database content in the build. A page that reads the database calls `await connection()`
  (or reads request data) first. (build: CI builds with a database address that fails)
- The proxy caches only `/_next/static/`. (review: R11)
- The plain server sends pages with `private, no-cache, max-age=0, must-revalidate`, never
  `no-store`: the browser asks again on every visit, and Back and Forward restore the page from
  the back-forward cache with the reader's place. (test: `src/public-server/server.test.ts`)
- API routes set `Cache-Control: no-store` unless a route says otherwise. (review: R5)
- An apply calls no refresh: no page is cached. (review: R1)

## 6. Database and migrations

- Change the schema only with Prisma Migrate: `npm run db:migrate` locally, `npm run db:deploy`
  on staging and prod. Never `prisma db push` outside a laptop experiment. (review: R8; CI applies
  the migrations from scratch)
- Never edit a migration that is on `main`. Add a new one. (review: R8)
- Before the data switch (the day new prod becomes the only place to edit), a change may be one
  step. (review: R8)
- After the data switch every change is additive, in two deploys (expand, then contract), because old
  and new code run side by side during a deploy. (review: R8)
  - *Rename:* add the new column, deploy code that writes both, backfill, then drop the old
    column in a later deploy. A plain `RENAME` needs a maintenance window the owner approves.
  - *Backfill:* a separate script, in batches, between the deploy that writes both and the one
    that drops.
  - Never drop and add in one migration.
- Test data is invented. No bulk production data in a migration, seed or test. The data import
  is a script that reads production data at run time and stores none of it. (review: R8)
- A constraint Prisma cannot express (`DEFERRABLE`) is hand-written SQL in a migration. The schema
  declares the plain `@@unique` with the same `map:` name, so Prisma sees no drift. The migration
  first checks the stored data and stops with a plain message. (test: `tests/db/constraints.test.ts`)
- The web app's database client (`getPrisma`, used by both servers) has a safety ceiling, not a
  speed budget: `DB_STATEMENT_TIMEOUT_MS` (default 10000), `DB_IDLE_IN_TRANSACTION_TIMEOUT_MS`
  (120000, never below a save's own limit) and `DB_CONNECTION_WAIT_MS` (10000). `createPrismaClient` sets none: the import, seed,
  migrations, backups and scripts stay unlimited. A save, preview, undo or merge sets no longer
  statement limit, as each statement is small. The web app's sessions turn off
  query compiling (JIT), which takes longer than our queries run. (test: `tests/db/database-limits.test.ts`)
- After a schema change, run `npm run db:content-model`. (test: `scripts/content-model/content-model.test.ts`)

## 7. Components, mobile and accessibility

- A file in `src/` has at most 300 lines and a function at most 120. Tests are exempt. (build)
- One component, one job. A page composes sections; a section composes shared UI. (review: R3)
- Supported sizes: the public site works at every width from a phone up; the admin is for a
  tablet in landscape (1080 px) and a desktop, never a phone or a portrait tablet. (test: the
  Playwright projects in `playwright.config.ts`)
- Design every public page at phone width first. (review: R9)
- Without JavaScript, every public page shows all its content and every link works. Interaction
  may need JavaScript. A script never takes over moving between pages: links are plain
  `<a href>`. (test: the `tests/db/plain-*.test.ts` files read the pages with no script;
  `src/public-server/plain-document.test.tsx`; `tests/e2e/seo.spec.ts`; review: R9)
- The main area (`<main>`) and the scrolling box of a `DataTable` have no `tabindex`: with one, Back on
  iOS goes to its top, not to the reader's place. Such a box holds a link or a button: from
  there the arrow keys scroll it. (test:
  `src/public-server/plain-document.test.tsx`, `src/components/ui/phone-table.test.tsx`)
- A value that a `"use client"` module exports reaches a server component of Next.js as a client
  reference, not as the value. A server module takes a constant from a plain module, or passes it
  to the client component as a prop. (test: `tests/db/plain-song-pages.test.ts` compares the HTML
  of both servers)
- The plain public server answers a curator as it answers a reader. The edit link and the Sources
  view are islands that ask `/api/viewer`. The server hands Next.js every request from Next.js's
  client router (an `RSC` or `Next-Router-*` header, or an `_rsc` query). It reads a request's
  path as a path: one that starts with `//` reaches no page and no file. (test:
  `src/public-server/server.test.ts`)
- A page asks `/api/viewer` at most once: every part that needs the role uses `useViewerRole`
  (or `viewerRole`), which shares one request per page path. Never fetch `/api/viewer` in a
  component. (test: `src/public-server/browser/curator-islands.test.tsx` counts the requests)
- Every page meets WCAG 2.2 AA: keyboard use, visible focus, labels, errors in text, contrast,
  targets of at least 24 by 24 px, nothing by colour alone. (test: axe in the e2e tests; review:
  R9)
  - The one exception: colour alone marks a song that someone other than Hunter sang, with
    "(sung by …)" for screen readers and the setlist key on screen. (test: `tests/e2e/public-show.spec.ts`)
- In every public list, table and grid, each cell lines up with the first line of its row, never its middle. (test: `src/app/row-alignment.test.ts` for the show row; review: R9)
- Colours and fonts come only from the tokens in `src/app/globals.css`. Text reaches 4.5:1, bars
  and borders 3:1. The serif is for headings, and for the text of a guide
  with blocks. The one other font is the quote's on the 404 page
  (`src/app/quote-font.ts`). (test: `src/app/band-colors.test.ts`)
- A new public page gets e2e tests at phone, tablet and desktop widths, with `checkPage`
  (`tests/support/public-page.ts`). (test)
- Public pages use the shared parts in `src/components/ui/` (`Card`, `Pill`, `DataTable`,
  `BandHero`, `Breadcrumbs`, `SectionHeading`, `TITLE_LINK`) and draw no copy of them. (test:
  `src/components/ui/shared-parts.test.tsx`; the copy detector)
- A name or a date that is a link in a list (Songs, Places, search results, the rows of shows, the
  lists of dates) looks like the text around it, with its underline on hover and on keyboard focus:
  `LIST_LINK`, or `list-link` in `globals.css`. A link inside a sentence is gold and underlined
  (`LINK`). (test: `src/app/list-links.test.ts`)
- Every public page is in the one page column (`PAGE_COLUMN` in `src/components/ui/styles.ts`):
  the site header, the tinted header, the body, the cite line and the footer. So every page has
  one left edge, and the site header lines up with it. A narrow page or part (About, Contact, a
  textbook guide's parts) limits its text inside the column, from its left edge; no rule in
  `globals.css` centres a column of its own. The 404 page's centred box is the one exception.
  (test: `src/components/ui/page-column.test.ts`, which reads `globals.css` too;
  `tests/e2e/public-page-column.spec.ts`)
- A list page (Shows, a date address, Songs, Places, Bands) has the one-row header (`ListHeader`):
  the title at the left, the key facts at the right, and no intro line. A filter adds no row: the
  breadcrumb is before the title and the steps are after it. Search results have the record pages'
  tinted header (`PageHero`). The intro text is only in the metadata description. On Next.js the header and its title are in the
  page's shell, outside Suspense; only the parts that read the request stream inside it
  (`StreamedArticle`, `StreamedPart`). The one exception is a date address
  (`src/app/(public)/years/[period]/page.tsx`): its title comes from the path, which Next.js reads
  at request time, so the whole page is inside Suspense. (test:
  `src/components/ui/list-headers.test.tsx`)
- The show list's header follows every filter: the title, the breadcrumb and the key facts come
  from the filters by one rule on both servers and in the browser (`showListHeading`), and the pill row
  sends each new heading to the header (`ListHero`). The ‹ › steps of one year, month or day are
  in the header only, never in the pill row; a step filters in place through the pill row, and
  its link works with no script. (test: `src/components/ui/show/list-hero-follows.test.tsx`;
  `tests/db/plain-shows-page.test.ts`)
- In the admin, remove, clear and delete are icon buttons (`IconAction`): × takes something off a
  line, a trash icon deletes a record. The full words are the accessible name and the tooltip.
  Never a text link or text button for these. (review: R9)
- A row of a list in an admin editor is the shared `ListRow` (a setlist row uses its parts): its fields open in place, and its
  one ⋯ menu holds the rest. (test: `src/components/admin/ui/list-row.test.tsx`; review: R9)
- An overlay that asks the curator to finish something is the shared `Modal`. A row's delete
  confirm stays inline beside its row. (test: `tests/e2e/admin-modal.spec.ts`)
- Every box that opens over or beside the page has the one `CloseButton` in its top-right corner,
  and Escape closes it. A menu and the cite form are not boxes: they have no ×. A drawer's id is
  an exported constant that its button names in `aria-controls`. (test:
  `src/components/admin/ui/close-button.test.tsx`)
- Page text, every note and the stored text of a source use the one `TextEditor`. Who sees a note
  is the one `VisibilitySwitch` ("Private", "Public"); the record keeps its own visibility. (test:
  `src/components/admin/ui/text-editor.test.tsx`)
- A box that picks a record is the shared `Combobox`. The address of a filtered
  list keeps every choice, and its form works with no JavaScript. A list
  the browser filters with no request is the shared `InstantTable`; the server renders the same
  view first. Every admin search box has a × while it holds text; the × and Escape clear it.
  (test: `tests/e2e/search-boxes.spec.ts`, `tests/e2e/admin-search-boxes.spec.ts`,
  `tests/e2e/instant-lists.spec.ts`)

## 8. Lean pages and performance

A page is lean by how it is built, not by a size test: content grows, so a size limit fails for
the wrong reason. Three rules (plan log, 2026-12-19; HSA-600):

- **Style the container, not each item.** A repeated item (a song in a setlist, a row, a card's
  link) carries no class of its own when its container can style it: the setlist has one class,
  and each song is a plain link and its title. A variant is a data attribute the container's CSS
  reads (`data-sung-by-other`), not a second class chain. Why: in the App Router the server sends
  every element twice, as HTML and as React's payload, so per-item markup costs double.
  A repeated part of a long list (a card's titles, its set lines, its header) is a plain function
  that returns elements, not a component: each component costs the server's render time, once
  per item (HSA-622: 30% of the `/shows` render). (review: R9)
- **The browser gets facts, not content.** A client component gets the smallest facts it needs,
  in the shortest form: show facts packed as one short word per show (`packFlags`), not a
  labelled record each. Content that does not change in the browser (a setlist, its notes) is
  drawn by the server and never passed to browser code as data. Next.js still sends what the
  server draws twice (HTML and React's payload) and refuses `react-dom/server` in a server
  component, so lean markup (rule 1) is the only lever on that copy. (review: R3, R9)
- **A page reads only what it shows.** A year page queries that year's shows; nothing reads the
  whole archive on every visit to draw part of it. A query limited to some shows puts that limit
  once, at the top of its `where`, never only inside each branch of an `OR`: Postgres then cannot
  start from those shows and reads every row (HSA-600: the card marks read all 8,340 segments
  for 109 shows). (review: R9)

A page design's pull request reports, for one real page, the markup bytes per byte of visible
text and the server time, before and after. That ratio does not move when content is added, only
when clutter is. `npm run measure:public` also gives a page's script bytes: every file it loads,
the files they import too (HSA-619).

- Core Web Vitals "good" at the 75th percentile on a phone: LCP ≤ 2.5 s, INP ≤ 200 ms,
  CLS ≤ 0.1. (unchecked)
- Server response for a page ≤ 200 ms on the droplet. (unchecked)
- A page makes a fixed number of database queries, never one per row. (speed check; review: R9)
- **A page has a limit on its queries and on the rows the database sends** (`limit` in
  `tests/support/page-loads.ts`), once its reads are cut to what it shows. No single query makes a
  page slow: many small reads do. A page over its limit fails the test: cut the reads, do not raise
  the limit. It does not see rows a query scans and leaves out, or a joined relation (review: R9).
  The song, place and band pages, the song and place lists and the search page have one; each other page gets one when its reads are cut. (speed check)
- A list longer than 200 rows is cut into pages, except an instant list: one plain table that
  the browser searches and sorts, with no groups above it and its rows on the page edge
  (`InstantTable`, `src/lib/lists/instant.ts`; the song and place lists). A pill that picks a
  name is read by the server. It checks the name against all the names of the pill, so a second
  pill never drops it, and each name shows the rows it leaves. Its rows stay lean (a name, its link, numbers), and its PR gives
  the page's HTML size.
  (review: R9; `tests/e2e/instant-lists.spec.ts`)

A page that misses a budget gives its reason in the pull request.

## 9. Checks before a pull request

```bash
npm run build      # type check, lint (no warnings), copy detector, production build, plain public server
npm test           # unit, component, then database tests (needs the test database)
```

All must pass. Which tests a change needs: [TESTING.md](TESTING.md). **The browser
suite (`npm run test:e2e`) is off for now**, in CI too (`.github/workflows/ci.yml`, job `e2e`): do
not run it until the owner turns it back on, and say in the pull request that it was not run. The
one exception: a GitHub agent run runs only the specs its prompt names
(`.github/workflows/claude-agent.yml`). So a guard in `tests/e2e/` does not hold today. A flaky test is quarantined, not retried until it passes
([TESTING.md](TESTING.md)).

## 10. Sign-in, roles and security headers

- Read the user only through `getCurrentUser()` (`src/lib/current-user.ts`). Never call `auth()`
  or read the session cookie elsewhere. (review: R11)
- Every admin page, action and route checks a role. (test: `src/app/admin/admin-pages.test.ts`;
  review: R11)
- An admin page's inner component starts with `await requireAdminPage();`, before it awaits
  anything that reads data. `AdminShell` checks too late. (test:
  `src/app/admin/admin-pages.test.ts`)
- Sign-up is closed: only an email with a `users` row signs in. Auth.js never writes a user.
  (test: `tests/db/auth.test.ts`)
- An agent token is stored only as its hash, belongs only to an `AGENT` user, and never opens an
  admin page. (test: `tests/db/auth.test.ts`)
- Sign-in requests and wrong token checks are rate limited (`src/lib/rate-limit.ts`). (test)
- Security headers come from one list, `src/lib/security-headers.ts`: `next.config.ts` sends it
  for every route, and the plain public server on every answer it makes. (test:
  `tests/e2e/admin-auth.spec.ts`; `src/public-server/server.test.ts`)
- No public route file, frame or footer imports a module that reaches the session
  (`@/lib/current-user`, `@/auth`, `next-auth`). A public route file is any file under `src/app`
  outside the admin and the API (the sitemap, robots.txt and the feed too), and the public API
  routes. The one exception is the show page's Sources view check. (test:
  `src/app/(public)/no-session.test.ts`)
- `robots.txt` disallows `/admin` and `/api/`, which also send `X-Robots-Tag: noindex`. (unchecked)
- No secrets in the repository; settings come from the environment. Never set
  `AUTH_GOOGLE_ISSUER` on staging or prod. (review: R11)

## 11. Agent edits (the MCP server)

An agent writes content only through the MCP server at `POST /api/v1/mcp`, never to the database.

- The route accepts only an agent token; a session never opens it. (test:
  `tests/e2e/admin-agent-mcp.spec.ts`)
- The import rules are policy and are not in this repository. They live in one private guide
  page (`agent-import-rules`) that `get_import_rules` reads. An agent cannot publish, rename or
  delete it. (test: `tests/db/import-rules.test.ts`)
- One general edit tool covers every content table. Add a task-specific tool only when a job
  proves clumsy. A tool adds no rule of its own. (review: R12)
- The agent never writes users, roles, tokens, sessions, changesets, the `entities` table,
  backlinks or addresses (`src/lib/content-access.ts`). It may add a list value but never update
  or delete one, and it never merges. (test: `src/lib/content-access.test.ts`,
  `tests/db/agent-changes.test.ts`)
- The agent never sets a field the schema marks `AGENT-READ-ONLY` (`AGENT_FORBIDDEN_FIELDS`), nor
  `Show.legacyData`. (test: `src/lib/validation/content.test.ts`)
- The content checks are built once from `src/lib/content-model.json`; the admin forms use them
  too. A check the show editor makes in the browser belongs in the shared save too. (test:
  `tests/db/editor-mcp-sync.test.ts`)
- Preview first, then apply with a one-time token. Apply re-checks every `rev`. (test:
  `tests/db/agent-changes.test.ts`)
- A token applies its own preview only when the server setting `AGENT_SELF_APPLY=true` is set
  (`src/lib/mcp/self-apply.ts`). Staging and prod set it. Without it, the user applies the
  preview in the admin by its number. When the agent asks the user first is one text,
  `AGENT_APPLY_RULE` (`src/lib/import-rules.ts`), which the preview and apply tools send. A call
  has no cap on its edits; `MAX_LIVE_PREVIEWS` caps the open previews. (test: `tests/db/agent-self-apply.test.ts`)
- The actor decides the path and the limits (`writePathOf`, `src/lib/roles.ts`). An agent undoes
  only an agent's change. (test: `tests/db/write-roles.test.ts`)
- A delete is refused while anything is attached, unless it is a delete with parts. The database
  `ON DELETE` rules are a last guard, never the check. (test: `tests/db/agent-changes.test.ts`)
- `src/lib/changes/readout.ts` is the one wording of a set of changes. It never prints raw flags
  or system fields, and marks private text "(private)". (test: `src/lib/changes/readout.test.ts`)

## 12. Admin edit forms and the shared save

Every admin edit goes through the same save as an agent edit.

- The edits have one shape, the MCP tool's: `{ op, type, id?, rev?, ref?, fields }`. Build them
  as pure functions in `src/lib/`. (test: the editors' unit tests)
- A form saves only through `saveAdminChangesAction` (`src/app/admin/save-action.ts`), on
  `saveAdminChanges`, or through `saveBuiltEdits` for a compound builder. It has no write logic
  of its own. (test: `tests/db/admin-save.test.ts`; review: R5)
- A form sends the `rev` it loaded, keeps its draft after an error, shows refusals in a
  `role="alert"` region, shows both versions of a conflict, and never shows a database error.
  (test: the editor specs; review: R5)
- Every save names its evidence once, through `EvidencePicker`. (unchecked)
- Every editor keeps its draft on the server through `useKeptDraft`. A draft of more than one
  change opens the review step. (test: `tests/db/review-step.test.ts`)
- One address per record: every editor is at `/admin/<kind>/<id>`. Never link `/edit`. (test:
  `src/app/admin/record-address.test.ts`)
- Never add a static `src/app/admin/works/` folder: it hides the `[kind]` route of every work.
  (review: R3)
- Every admin page is listed once in `src/lib/admin-nav.ts`. (test: `src/lib/admin-nav.test.ts`)
- Every record type has one full-width index at `/admin/<kind>`, built from the shared parts in
  `src/components/admin/index/`. It holds every row, with no pager, and filters and sorts them in
  the browser. Its search, chips and sort are in the address. No list of records sits beside a
  record. Only `src/lib/admin-index.ts` builds these addresses. (test:
  `src/lib/admin-index.test.ts`, `tests/e2e/admin-indexes.spec.ts`)
- Every stored record opens in the one `RecordShell`: the list card on the left, the detail panel
  on the right, one header and one `SaveBar`. A new record uses `NewRecordFrame`. The header holds the only previous
  and next links and the only ⋯ menu; an editor adds no buttons or menus to it. (test:
  `src/components/admin/work-editor/work-editor.test.tsx`,
  `src/components/admin/show-editor/show-editor.test.tsx`,
  `tests/e2e/admin-record-header.spec.ts`)
- The panel's fields sit in open cards, each label above its field. No closed groups and no
  one-line summaries. The panel body is the one scroll, with no page-level sideways scroll, and a
  card never clips its content. (test: `tests/e2e/admin-record-shell.spec.ts`; review: R9)
- "Back to <list>" and previous and next wait while the record has unsaved changes. (test:
  `tests/e2e/admin-record-shell.spec.ts`)
- What each editor's cards hold, and their order, is in its component and that component's test,
  not here. (test: the `*-editor.test.tsx` files)
- An editable list is one entry in `LIST_CONFIGS`. Only the admin path updates or deletes a list
  value. (test: `tests/db/admin-lists.test.ts`)
- One record type's editor never imports another's. (build: folder boundaries)
- A page that a public read never selects from (old-site data, a source's text) stays admin-only.
  (test: the leak test)

## 13. The public read layer

Every public page reads through `src/lib/data/public/`. A record is public when its own flag is
true and the record it sits inside is public too.

**What the curator keeps private.** Each kind below is hidden from every public output: the pages
of both servers, the stored show list, search and suggestions, the menu and the sitemap, wikilinks,
page metadata and JSON-LD, and the logs. (test: `tests/db/realistic-archive.test.ts`, one leak
test per kind)

1. **Private notes:** a note with its flag off, on any record.
2. **Whole shows:** a private show, with its sets and setlist.
3. **A private venue:** the place itself. A city or region it sits in stays public.
4. **Private sources:** a private source, and a source's extracted text. The Sources box may credit
   a private GDSets image, but only by its kind, the fact it gives and its GDSets page: never its
   title, the image or a note. (test: `tests/db/show-sources-box.test.ts`)
5. **Guide pages:** a private page, and any link to it.
6. **Rights-limited lyrics:** words as heard and a version's wording, unless their flag allows them.
7. **Citation notes:** a citation's note and its excerpt. No public page shows them.

**The generic rule.** Any other kind keeps a working private flag. A private record is hidden
wherever it would appear by name or link, and it drops out of lists and counts. A wikilink to it
shows the author's own words, with no link. (test: the leak test's generic case;
`tests/db/text.test.ts`)

- Visibility is one table in code (`src/lib/data/visibility/rules.ts`). A public read uses only
  its builders and never names `isPublic` itself. A new kind gets a row first. (build; test:
  `tests/db/visibility.test.ts`)
- Counts follow visibility: a private set, band or place adds nothing. (test:
  `tests/db/agreement.test.ts` for a private set; unchecked for a private band or place)
- A field the schema marks `PRIVATE` is never selected by a public read. (test:
  `src/lib/visibility/private-fields.test.ts`; the leak test)
- A public read lists its fields with `select`, never `include`. (test:
  `tests/db/public-show.test.ts`)
- A text behind a flag (`FLAG_GATED_FIELDS`) is selected only with the flag in the `where`.
  (test: `tests/db/public-show.test.ts`, `tests/e2e/public-show.spec.ts`)
- A related record's name shows only when that record is public. (test:
  `tests/db/public-show-list.test.ts`)
- A set is a flat list: no code nests rows or reads a parent. (test: `tests/db/constraints.test.ts`)
- A hidden segment keeps only its order and join mark, so a segue chain stays true. (test:
  `src/lib/shows/join-chain.test.ts`)
- An unknown or private record answers a real 404. (test: the public browser specs)
- Every count comes from the counting module; new code never counts on its own. A raw query
  takes the counted shows from `countedShowIds`. (build; test: `tests/db/counting.test.ts`)
- A count of plays counts shows, not segments. (unchecked)
- A list of shows reads the listed-show rule (`listedShowWhere`: any show type), and its numbers
  count results. A play stat (times played, gaps, debuts) reads the counted-show rule. The show
  totals of a place, a band and a person, and every filter, read the listed-show rule. A studio
  session or an interview is listed, marked by type, counted in those totals, and counted in no
  play stat. (test: `tests/db/public-show-list.test.ts`; `tests/db/shown-and-totals.test.ts`)
- A public page never shows or matches a work's match spelling; it matches the title and the
  shown names. (test: `tests/db/public-show-list.test.ts`)
- A show's sources on the public page: the Complete view's Sources box names its public credits
  (catalogue, "Sources box"). The Sources view, with every citation per fact, private ones
  included, is for a signed-in admin only. A citation's note is private: only that view and the
  editor show it. (test: `tests/e2e/public-show.spec.ts`; `tests/db/show-sources-box.test.ts`)

## 14. Internal links

- A record's name is a link to its page: the admin page in the admin, the public page on the
  public site. (review: R10)
- A count of records is a link to the list of those records. (review: R10)
- Plain text only where no page exists yet. (review: R10)
- Link text says what it opens; a bare count adds a visually hidden phrase. (test: axe; review:
  R10)
- Every address comes from `src/lib/record-links.ts` or `pathFor`. A page never writes a record
  address by hand. (unchecked)

## 15. The review checklist

An independent reviewer, a fresh agent that did not write the change, checks every pull request
before it merges. It reads the diff, this file and the ticket. The build and tests already pass.

- Report each finding with its item, for example "R1: the song list sorts names on its own".
- Skip an item the change does not touch. Say "no findings" for the rest.

**R1. One decision, one place** (principles 1 to 3). Each decision about the data is made in its
catalogue module. Look for a rule written again in other words: a filter on a flag, a sort, a
count, a phrase. A new shared module has its catalogue row. No data read is cached across
requests, except the plain server's stored show list (section 5).

**R2. Shared before second use.** When a second part needs a decision, this pull request moves it
to its shared home. A follow-up ticket is not enough.

**R3. Thin pages and components** (sections 2, 7 and 12). Pages and routes decide nothing. Client
components are small leaves and get only the fields they show. The admin has no JSON API. One
component, one job; components export PascalCase names.

**R4. Input at the edge** (section 3). Zod checks every input at the edge. IDs go through
`parseId` or `idSchema`.

**R5. One error shape and one wrapper** (sections 3, 4 and 12). `AppError` with safe text. Only
the data layer sees Prisma errors. Every admin change goes through `defineAction` and the one
save; every API route through `defineRoute`.

**R6. API versions** (section 2). Routes for other programs are under `/api/v1/`; a version only
adds.

**R7. Stored values** (section 4). No made-up month or day. A three-state flag keeps `null`. Public
code reads a stored slug and never makes one.

**R8. Migrations and data** (section 6). Prisma Migrate only. A migration on `main` is never
edited. The data switch rules hold. No bulk real data in a migration, seed, test or document.

**R9. Pages for every reader** (sections 5, 7 and 8). Phone width first. Without JavaScript, all
the content shows and every link is a plain `<a href>` that works. Keyboard use, focus,
labels, errors in words and nothing by colour alone, beyond what axe finds. Icon buttons for
remove, clear and delete. A fixed number of queries per page. Lists over 200 rows are paged, or are lean instant lists (section 8).

**R10. Links** (section 14). Names link to their pages, counts to their lists, and link text
says what it opens.

**R11. Sign-in and secrets** (sections 5 and 10). The user is read only through `getCurrentUser`.
Every admin page, action and route checks a role. No secret, token or personal detail is in the
repository. The proxy caches nothing but `/_next/static/`.

**R12. Agent tools** (section 11). One general edit tool. A task-specific tool only when a job
proves clumsy, with no rule of its own.

**R13. Behaviour and tests.** The change does what its ticket asks, and nothing else. A new rule
has a test that fails when the rule changes. A test that only repeats another is removed.

**R14. Real data before merge.** When the change touches a data module or a page, the reviewer
runs these on a local copy of the real data, never in CI:

1. Snapshot every count (plays per work, shows per place, band, person and year) before and
   after. Explain every difference in the pull request.
2. Time each page type against the speed check's budgets.
3. Run the save-rule report and the leak scan.

**R15. The documents describe what exists** (principle 5). This file changes in the same pull
request as its rule. A new rule names its guard. Planned work stays in Jira.

### Rules with no test

Review checks these by hand until a test exists:

- A note is public only when its own flag is on and a public record holds it.
- Source content shows only when the source has a known license.
- A show label is the date, plus the time or label when the date has more than one show.
- A show's one main set has no set label.
- A segment label reads the title, "unknown song", or "Robert Hunter, between songs".
- The bill sentence reads "Opened for …. Also on the bill: …".
- A merge points the loser's addresses at the survivor.
- A reference whose source record is private is left out.
- The public error page shows no error details and no record data.
- The save writes no citation from its evidence.
- Undo works only while the column names are as they were.
- The legacy import puts the old site's contributors' names on the credits page.
