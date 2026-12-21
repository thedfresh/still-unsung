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
  - *Leak test:* no public page load shows a private record or a `PRIVATE` field.
  - *Speed check:* each page load against its budget (5 ms a record query, 15 ms a whole-archive
    pass, 40 ms and 15 queries a page). It reports only, until `ENFORCE_SPEED_BUDGETS` is set.
  - *Song numbers:* on every show, the numbered rows are the counted plays of `countedIn`.
  - A new public page adds its load to `tests/support/page-loads.ts`.
- **One render per request** (`tests/db/render-once.test.ts`). Keep `partialPrefetching` off in
  `next.config.ts`: on, it renders every page twice. The test needs a build. (test)
- **Shared-modules line.** Every pull request description has a line that starts
  `Shared modules used or created:` and names them, or says "none". (test:
  `scripts/pr-body.test.ts`)
- **Catalogue test** (`scripts/guardrails/catalogue.test.ts`). It fails when a path in the table
  below does not exist, or when a folder under `src/lib/data/` has no row. (test)

## Catalogue of shared modules

One row per decision about the data: the module that makes it, and its guard. Add the row in the
ticket that builds the module. Before you write a decision about the data, find its row here.

| Decision | Module | Check |
|---|---|---|
| Visibility: is a record public, through its parent too | `src/lib/data/visibility/rules.ts` (`visibleWhere`, `hiddenWhere`, `visibleSql`) | Lint; `tests/db/visibility.test.ts`; `tests/db/agreement.test.ts` |
| A person's page (HSA-633): a public person with a slug has a page only with something of their own to show: a public lineup entry, vocal entry, credit on a public work, default singer row of a public work, bill place, reference from a public source, or page text. Robert Hunter always has one (he played every listed show). A person who only taped or contributed has none: no address (404 on both servers), no sitemap entry, no people list row, no public search result or suggestion (`pagesOnly` in `matchNames`), no wikilink, no admin link to the page; the name shows as plain text. A show or song list's name filter still matches such a person, with no slug. One Prisma form and one SQL form (`personPageWhere`, `personPageSql`). The people list is narrower: it needs a counted show, a vocal entry at one or a credit | `src/lib/data/visibility/person-page.ts` | `tests/db/person-page.test.ts` |
| Private fields: never public, never set by the agent | `src/lib/visibility/private-fields.ts` (the schema's `PRIVATE` and `AGENT-READ-ONLY` marks) | `src/lib/visibility/private-fields.test.ts` |
| Show order, the show index, previous and next | `src/lib/data/order/show-order.ts`, `show-index.ts`, `show-neighbours.ts` | Lint; `tests/db/show-order.test.ts` |
| Distinct set positions (save rule 9), segment sort keys (11) and bill positions (16) are also held by the database: three unique keys, deferred to the end of a save | `prisma/migrations/20261209160000_deferrable_order_constraints/`; `src/lib/data/order/order-keys.ts`; plain words in `src/lib/data/rules/database-words.ts` | `tests/db/constraints.test.ts` |
| Partial-date ranges: within, overlap, end after start | `src/lib/order/date-range.ts`; SQL `withinDatesSql` in `src/lib/data/order/sql.ts` | `src/lib/order/date-range.test.ts` |
| Date validity: a stored date can be | `src/lib/dates/validity.ts` (save rule 26) | `src/lib/dates/validity.test.ts` |
| A moment in the admin and the agent's lines: the date and the minute in UTC (`utcMinute`) | `src/lib/dates/utc-minute.ts` | `src/lib/dates/utc-minute.test.ts` |
| Name sort: a leading article and punctuation ignored | `src/lib/order/names.ts`; SQL `nameSortSql` | Lint; `src/lib/order/names.test.ts` |
| List positions and moves in an ordered list (`moveKept`: a move among the rows not removed); which rows of a draft's list are new, moved or changed (`rowChanges`). A move marks only the row moved (`movedRows`: the fewest rows that explain the new order). The save bar counts changes as the user made them (`countedChanges`, `countedEdits`): one move is one change, though the save renumbers the rows around it. The UI is the shared list (`RowList`, `ListRow`, `MoveButtons`: drag handle and ↑ ↓ on every ordered row, a pointer drag that works by touch, the changed-row fill and dot); the setlist rows use its parts, with ↑ ↓ on the selected row only (HSA-533) | `src/lib/order/list-positions.ts`, `src/lib/order/move-item.ts`, `src/lib/order/row-changes.ts`; UI `src/components/admin/ui/list-row.tsx`, `src/components/admin/ui/pointer-drag.ts` | `src/lib/order/move-item.test.ts`; `src/lib/order/row-changes.test.ts`; `src/components/admin/ui/list-row.test.tsx`; `tests/e2e/admin-reorder.spec.ts` |
| Equal values, whatever the key order | `src/lib/same-value.ts` | `src/lib/same-value.test.ts` |
| Counting: a play, a show, a gap, a debut; every count. A card's mark of a segment: the union of the played-or-heard rule and the rule for a show that does not count (`performedAtListedShowWhere`), worded by `cardMarkOf`; the marked segments of many shows, read flat (`cardMarkedSegments`). A timeline card reads only the heard ones, the marks its line uses (`cardHeardIds`, HSA-630) | `src/lib/data/counting/where.ts` and its folder (`card-marks.ts`); `src/lib/counting/play-marks.ts` | Lint; `tests/db/counting.test.ts`; `tests/db/agreement.test.ts`; `tests/db/timeline-cards.test.ts` |
| Words sung and work left: a passage of the words version is sung, not heard or not sung (`passageState`); a segment's words are documentable (a play by `playWhere` whose words version, else its work's display version, has passages) and documented (a passage covered, sung or not heard); "N of M" per show and per song in one query a page; the filters "Words not done" and "Lyrics not groomed" (only the curator's mark). The segment panel's switch: the portion laid on the words version's places, or none when it repeats a passage or leaves the order (`placeMarks`), the cycle (`nextPassageState`), and the draft's edit of one place (`setPlaceState`) and of every place ("Fill in from the words version", `fillFromVersion`): a stored entry taken off in the draft comes back only at the place its stored position fits | `src/lib/data/progress/` (`rules.ts`; the list forms in `where.ts` and `lists.ts`); `playWhere` in `src/lib/data/counting/where.ts`; the switch's words in `src/lib/data/wording/passages.ts` (`PASSAGE_STATE_WORDS`); `src/lib/shows/draft-words-switch.ts` | `src/lib/data/progress/rules.test.ts`; `src/lib/shows/draft-words-switch.test.ts`; `tests/db/progress.test.ts`; `tests/db/words-switch.test.ts` |
| Place tree: the chain, what is inside, rolled-up counts and first and last shows | `src/lib/places/tree.ts`, `src/lib/data/places/tree.ts` | `src/lib/places/tree.test.ts`; `tests/db/public-places.test.ts` |
| Name use: which shows use a name of a place; a show with no name of its own counts under the main name | `src/lib/places/name-use.ts`, `src/lib/data/places/name-use.ts` | `src/lib/places/name-use.test.ts` |
| A place's main name (item 194): the name the curator marked (`Place.mainNameId`), else the latest, the last by position (`mainPlaceName`). It is the place's title on the site and in the admin, its address, its search label, and the name a new show gets; a show that carries a name keeps it. Every read takes the mark and the names through one select (`MAIN_PLACE_NAME`, `PUBLIC_MAIN_PLACE_NAME`) or one SQL (`mainNameSql`); none picks a name by its own order. The mark is one of the place's own names (save rule 19); the Names card sets it ("Main name") and its note says which name the site shows and why (`placeNamesNote`) | `src/lib/data/labels/main-place-name.ts`; the reads in `src/lib/data/places/main-name.ts` and, in SQL, `src/lib/data/search/place-name.ts`; the words in `src/lib/data/wording/places.ts`; the delete of a place with its main name in `src/lib/data/compound/main-name-pointer.ts` | `src/lib/data/labels/main-place-name.test.ts`; `src/components/admin/place-editor/place-editor.test.tsx`; `tests/db/place-main-name.test.ts`; `tests/db/place-source-editors.test.ts` |
| What the save tidies: trimmed text, a talk segment's parts | `src/lib/records/stored-text.ts`, `src/lib/counting/talk.ts` | `tests/db/editor-mcp-sync.test.ts` |
| Band group of a show, the band theme | `src/lib/band-group.ts`, `src/lib/band-theme.ts` | `src/lib/band-group.test.ts`; `tests/db/public-show-list.test.ts` |
| Setlist: flat rows, runs, song numbers, the compact setlist | `src/lib/data/setlist/` (`forShow`, `runs`, `numbers.ts`, `compact.ts`) | `tests/db/setlist.test.ts`; `tests/db/realistic-archive.test.ts` |
| The Complete view's setlist line: what leaves the line (titles only stay), the numbered notes, the standard medleys, where a "tape cut" mark shows | `src/lib/shows/setlist-line.ts`; `src/lib/data/setlist/standard-medleys.ts`; wording in `src/lib/data/wording/show-page.ts` | `src/lib/shows/setlist-line.test.ts` |
| A show has a setlist: a public segment in at least one set; sets with no segment count as no setlist (`hasSetlist`; the same rule as one query for the show list's "A known setlist" switch, `showsWithSetlist` in `src/lib/data/shows/public-list.ts`) | `src/lib/shows/setlist.ts` | `src/lib/shows/setlist.test.ts`; `src/components/ui/show/complete-view.test.tsx` |
| Show list: which shows, from which filters. The kinds of show: concerts, studio sessions, interviews, spoken word (studio session and interview by the show type's name, `showTypeKind`; spoken word when every public set is a Reading set, `isSpokenWord`, item 195; a concert is none of these, `isOfKind`); none ticked means all, else a show of at least one ticked kind lists (`kindPasses`); only shows with a public recording; only shows with a known setlist. The `/shows` address: its keys and defaults (`SHOWS_LIST`; `kind` once per ticked kind, all four the same as none, `tidyKinds`; the old `studio`, `interviews`, `spoken` keys of HSA-592 still read, `kindsOfOldAddress`; `parseShowListQuery`), the Years boxes as a `date` range (`yearsDate`), the chips of the active filters (`showListChips`; beside the pill row only a link's filters, `linkChips`). The pill row (HSA-593): one shared component; a page passes the shows it filters, and the browser filters them by the same rules as the server (`passes`); each pill's counts (`yearBars`, `bandCounts`, `kindCounts`), its words (`pillWords`) and the count (`shownOfWords`); the filter in the address (`useAddressFilter`). Below `sm` a pill's panel is a bottom sheet with a "Show N shows" button (HSA-598, `sheetButtonWords`). The Years pill (HSA-618) is two native pickers, first in the row, that apply at once: only years with shows (`yearChoices`); its chart button opens the year chart under the row; a bar chooses its year as the pickers do, so every click in the row filters (`YearChart`, `chooseYears`). The pills are cream and tan, dark gold when on; no black fill, and no purple (a band's colour). A filter change shows in the count at once; the cards take it a frame later, the list faded on a slow redraw (`CardsStyle`, `useDrawnFilter`). The date filter is one span (HSA-631): a year, a month, a day or a range, read by the partial-date rule (`liesWithin`: a show dated only 1978 is not in May 1978), the same in the browser and on the server (`passes`; each show's facts carry its date's known parts). The date addresses are the one list filtered (HSA-631): `/shows/1978`, `/shows/1978-05`, `/shows/1978-05-13`, `/shows/1977-1979` (whole years: one hyphen, `periodText`; `1977--1979` still reads, `parsePeriod`), `/shows/1978-05--1978-08`. The filter reads the path's period first, then the query (`listFilterOf`, `periodOfPath`), and one function writes the address (`listFilterHref`) with `history.replaceState`. A single year, month or day has ‹ › that filter in place (`periodSteps`: a year steps to the nearest year with shows). The search results' show sections (HSA-597) use the same row and slim rows over the shows found (`FoundShows`; `browserListOfShows` gives their rows and facts, any visible show). | `src/lib/data/shows/public-list.ts` (`filterShows`, `flagsOfShows`); `browserListOfShows` in `src/lib/data/public/show-list.ts`; `src/components/ui/show/found-shows.tsx`; `showTypeKind` in `src/lib/data/wording/shows.ts`; `src/lib/shows/show-kinds.ts`, `show-filters.ts`, `show-list.ts`, `src/lib/shows/period.ts` (`parsePeriod`, `periodText`, `periodPath`, `periodSteps`), `src/lib/validation/show-list.ts`; UI `src/components/ui/show/pill-bar.tsx`, `pill.tsx` (the `Pill` and the one `Chevron` of every drop-down), `pill-panels.tsx`, `period-pill.tsx`, `years-pill.tsx`, `cards-style.tsx`, `address-filter.ts`, `filtered-shows.tsx`, `filtered-cards.tsx`, `show-rows.tsx` | `tests/db/public-show-list.test.ts` (the browser and server lists agree, at each date address too); `src/lib/shows/show-kinds.test.ts`; `src/lib/shows/show-filters.test.ts` (each address form); `src/lib/shows/period.test.ts`; `src/lib/shows/show-list.test.ts`; `src/components/ui/show/filtered-shows.test.tsx`; `src/components/ui/show/filtered-cards.test.tsx`; `tests/e2e/public-show-list.spec.ts`; `tests/e2e/public-year-timeline.spec.ts` |
| Tapes we're looking for (HSA-626): which public shows the tapes page lists. The setlist list (the default): a setlist (`hasSetlist`) and no public recording. The dated list (the toggle): a known year or a setlist, and no public recording, so it holds the setlist list. The curator's choice per show (`ShowTapeWant`; a show with no row is `AUTOMATIC`) wins over the rule, a recording included: `ALWAYS` lists the show in both lists, `NEVER` in neither (`isTapeWanted`). The reader gives each listed show in the show order with its slim row (`showRowOf`), band group, the songs of its public setlist whatever the show type (the segments a card marks, `cardMarkedSegments`, numbered by `countSongs`; not the counted-play rule, so a studio session or a radio show has its count) and public note, never the private reason, in a fixed number of queries (`listTapesWanted`; with both lists' counts, `readTapesWanted`). A show's delete takes its entry. The show editor (HSA-628): the card's three choices and what Automatic does now for the stored show (`automaticWords`, from the same reads limited to the show, `readTapeWant`); the entry is a list of at most one in the show's one draft, and an empty entry (Automatic, no note) is not stored, or is deleted; Automatic keeps no reason (`tapeWantChanges`). The agent server's `get_record` on a show returns the entry (`tapeWant`). The page's address (HSA-627): `/tapes-wanted` is the setlist list, `?list=dated` the dated list; any other value is the default (`tapesListOf`, `tapesListHref`) | `src/lib/shows/tapes-wanted.ts`; `listTapesWanted`, `readTapesWanted` in `src/lib/data/public/tapes-wanted.ts`; `showsWithRecording`, `showsWithSetlist`, `groupOfShow` in `src/lib/data/shows/public-list.ts`; `cardMarkedSegments` in `src/lib/data/counting/card-marks.ts`; `src/lib/shows/draft-tape-want.ts`; `src/lib/data/shows/edit-tape-want.ts`; UI `src/components/admin/show-editor/tapes-wanted-section.tsx` | `src/lib/shows/tapes-wanted.test.ts`; `src/lib/shows/draft-tape-want.test.ts`; `src/components/admin/show-editor/tapes-wanted-section.test.tsx`; `tests/db/tapes-wanted.test.ts`; `tests/db/show-tapes-wanted-editor.test.ts` |
| Sources of a show: the citations on the show and on its parts (sets, segments, bill and lineup entries, recordings, and a segment's portion, variants, renditions, appearances and singers), public or not; the admin Shows index's Sources column (`showCitationCounts`) and its "No source" filter (`showNoSourceWhere`) | `src/lib/data/shows/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| The Complete view's Sources box (HSA-634): which lines (Show, or Date and Venue when no one source covers both; Time; Setlist; Review), which credits each line names, and the words of a credit. One source cited for the whole show is one line with no label. A person is named on the line of each fact they gave, by name, linked only to a page. A circulating recording is the setlist's source with no citation. A blog post is its blog and author; it is known by its kind or by its address on a blog host. A private source gives no credit, except a citation whose place is a GDSets page ("Poster on GDSets", once a line). The read: the show record's own citations in one query, never a private source's title, address, text or Zotero data, never a citation's note or excerpt (`loadShowCredits`); the Verbose and Sources views read the citations of the show's parts, "Written about" and "Mentioned in" themselves (`getPublicShowEvidence`). The page's JSON-LD names the box's credits (`sourcesBoxNames`) | `src/lib/shows/sources-box.ts` (`buildSourcesBox`); `src/lib/data/public/show-credits-queries.ts`; `getPublicShowEvidence` in `src/lib/data/public/show.ts`; UI `SourcesBox` in `src/components/ui/show/complete-sections.tsx` | `src/lib/shows/sources-box.test.ts`; `tests/db/show-sources-box.test.ts`; `tests/db/plain-show-page.test.ts` (what each view reads); `tests/e2e/public-show.spec.ts` |
| Sources of a song: the citations on the work and on its parts (passages, versions, credits, default singers, suite parts, and a version's bases, passages, variants and variant passages), public or not; a performance's citations count for its show. The admin song list's Sources column (`workCitationCounts`) | `src/lib/data/works/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| Admin song list: "Hunter songs" are the works of a kind that counts as a song by default (`songKindWhere`); Shows is the count of the work's own page (`workPageSummaries`), and the song screen's "Played at N shows" reads the same rule (`workShowSpan`, in `src/lib/data/counting/plays.ts`; `tests/db/work-performances.test.ts`); "Played by" is a play the Shows column counts (`countedPlayWhere({ anyKind: true })`) at a show of the band group (`groupWhere`), and First and Last are the years of those shows (`ShowIndex.yearSpan`); the chips are in the address (`listFilterOf`) | `src/lib/data/entity-lists.ts` (`listEntities`, `workFilterWhere`); `songKindWhere` in `src/lib/data/counting/where.ts`; `workPageSummaries` in `src/lib/data/counting/plays.ts`; `groupWhere` in `src/lib/data/shows/list.ts`; `listFilterOf` in `src/lib/entity-lists.ts` | `tests/db/admin-list-filters.test.ts` |
| Admin people, bands, places and sources lists: Shows is the count of the record's public page (`personShowSpans`, `bandShowSpans`, `placeCounts`); First and Last are the years of the earliest and latest of those shows that has a year (`ShowIndex.yearSpan`); a person's roles come from the person's links (`personRoles`, `personRoleWhere`); a band's members are the people with a band-level lineup entry (`bandMemberCounts`); a record has page text when its text is neither null nor empty (`hasPageText`, `noPageTextWhere`); a source's facts cited are the citations that use it (`sourceCitationCounts`, `sourceNotCitedWhere`); a place's name is its main name (`mainNameOf`, item 194); each page's own columns in a fixed number of queries (`pageFacts`) | `src/lib/data/entity-lists.ts`; `src/lib/data/entity-facts.ts`; `src/lib/data/counting/people.ts`, `src/lib/data/counting/shows.ts`; `yearSpan` in `src/lib/data/order/show-index.ts`; `src/lib/people/roles.ts`, `src/lib/data/people/roles.ts`; `src/lib/data/membership/members.ts`; `src/lib/data/text/page-text.ts`; `src/lib/data/sources/cited.ts` | `tests/db/admin-list-filters.test.ts` |
| Show time and the order on a date (save rule 5) | `src/lib/data/shows/show-times.ts` | `tests/db/show-times.test.ts` |
| Same event: the other shows with a show's event name | `src/lib/data/shows/same-event.ts` | `tests/db/same-event.test.ts` |
| More shows (Complete view, HSA-568): the other shows with a page on the same full date, and the previous and next show with a page at the same place and by the same band, from the show index (`moreShowIds`); each link names a show by date and place, never a song count (`getMorePublicShows`) | `src/lib/data/shows/more-shows.ts`; `getMorePublicShows` in `src/lib/data/public/show.ts`; words in `src/lib/data/wording/show-page.ts` (`MORE_SHOWS_WORDS`) | `tests/db/more-shows.test.ts`; `src/components/ui/show/complete-view.test.tsx` |
| Firsts and lasts (Complete view, HSA-568): a play's counts past the user's thresholds: the only, first and last known play, the number of each play of a song at `RARE_PLAYS` shows or fewer, a return after `BUSTOUT_GAP` shows or more (`playCounts`); worded as "known" (`playCountText`) | `src/lib/counting/play-marks.ts`; `showStats` in `src/lib/data/counting/plays.ts`; the list in `src/lib/shows/show-stats.ts` | `src/lib/shows/show-stats.test.ts`; `tests/db/show-stats.test.ts` |
| The segment panel: the rows it steps through (a show's setlist, or one work's rows), the row it opens at (`openingPanelRow`, `?row=last`), where the row is (`panelWhereWords`), the row its segue runs into (`segueTarget`), the "Sung by" chip (`sungByWords`); a setlist row's difference tags (`rowTags`) and its change mark, which a change to its words sung or to its citations sets too (`rowMark`); a work's "Every performance" list, one row per segment of the work, oldest show first, in a fixed number of queries, with a square per place of its words version (`placeStates`, the rule the switch reads; "order" when the portion leaves the version's order; the open show's rows from its draft, `draftSquares`), a tag on each row the header's count leaves out (`performanceTag`, in `src/lib/data/counting/plays.ts`), and the changed dot on each row whose show keeps a draft (`keptDraftKeys`, in `src/lib/data/drafts/index.ts`); the performance open beside the list (`?play=`: `performanceHref`, `openSongPerformance`) in its show's own draft and save bar (`SongPerformance`, `useEditorValue`, `DraftSaveBar`). The toggle chip and the choice chip of a card (`ToggleChip`, `ChipSelect`) | `src/lib/shows/segment-panel.ts`; `rowTags`, `rowMark` in `src/lib/shows/setlist-row.ts`; `src/lib/data/shows/work-performances.ts`; `performanceHref` in `src/lib/admin-index.ts`; `src/components/admin/show-editor/song-performance.tsx`, `src/components/admin/show-editor/draft-host.tsx`; `src/components/admin/ui/chips.tsx` | `src/lib/shows/segment-panel.test.ts`; `src/components/admin/show-editor/segment-panel.test.tsx`; `src/components/admin/work-editor/work-editor.test.tsx`; `tests/db/work-performances.test.ts`; `tests/e2e/admin-segment-panel.spec.ts` |
| New show, new record from a list page | `src/lib/shows/new-show.ts`, `src/lib/records/new-record.ts` | `tests/db/new-show.test.ts`; `tests/db/new-record.test.ts` |
| A new person, place, band or work made in another editor; its key; any person field of the show and lyric drafts can name a new person (`refNewPeople`); one typed name is one new record across a draft (`newBandsInDraft`, `lyricPeopleOf`, `workPeopleOf`); a record editor's field that names a new place or band, and a source's content that names a new work, made first in the same save (`newFieldEdits`, `newWorkEdits`) | `src/lib/people/new-person.ts`, `src/lib/records/new-records.ts`, `src/lib/records/record-edits.ts`; `keyFor` in `src/lib/data/addresses/slugs.ts` | `tests/db/new-person.test.ts`; `src/lib/shows/draft-recordings.test.ts`; `src/lib/shows/draft-show.test.ts`; `src/lib/lyrics/draft.test.ts`; `src/lib/works/work-edits.test.ts`; `src/lib/places/place-edits.test.ts`; `src/lib/sources/source-edits.test.ts`; `tests/db/work-editor.test.ts`; `tests/db/place-source-editors.test.ts` |
| Show delete and record delete: what goes, what blocks | `src/lib/data/shows/delete-show.ts`, `src/lib/data/compound/record-uses.ts`, `src/lib/data/records/delete-record.ts` | `tests/db/show-delete.test.ts`; `tests/db/record-delete.test.ts` |
| Record merge: what moves, what goes as a twin | `src/lib/data/records/merge-record.ts`, `src/lib/compound/merge-names.ts` | `tests/db/record-merge.test.ts`; `src/lib/compound/merge-names.test.ts` |
| Compound actions: delete with parts, merge, moves, split, join | `src/lib/data/compound/` (`parts.ts`, `expand.ts`), `src/lib/compound/moves.ts` | `tests/db/compound-actions.test.ts` |
| Rename: the wikilinks that name a record by its old name | `src/lib/data/compound/rename-links.ts` | `tests/db/rename-links.test.ts` |
| Address: a record's path, what a public path answers, slugs | `src/lib/data/addresses/` (`paths.ts`, `resolve.ts`, `slugs.ts`, `keep-old.ts`, `reslug.ts`); `src/lib/records/slug-edit.ts` | `tests/db/addresses.test.ts`; `tests/db/slugs.test.ts` |
| Wording: how a stored value reads | `src/lib/data/wording/` | `src/lib/data/wording/shows.test.ts`; lint |
| Doubt on a public page: a small boxed "?" after the doubtful fact (HSA-554), its words as hover and screen-reader text; the doubt words come from `publicDateMark`, `dateDoubt` and `publicCertaintyWords`. The show page's header says the quiet words "(not certain)" instead (`quiet`, `NOT_CERTAIN_WORDS`; HSA-567). A plain set shows no label (`setLabelOf` in `src/lib/data/labels/set-label.ts`) | `src/components/ui/uncertain-mark.tsx` | `tests/e2e/public-year-timeline.spec.ts`; `src/components/ui/show/show-header.test.tsx` |
| Labels: what a record is called, the place line, the card; the words a shared work title adds, in a pick list and a slug | `src/lib/data/labels/` | `src/lib/data/labels/labels.test.ts`; `src/lib/data/labels/work-title.test.ts` |
| Labels of repeated items in the admin: named by what each is (a person, a name, a passage, a work, a note's first words), never by its row number; "the new <thing>" for an empty row; "no. 1", "no. 2" only when two read alike (`itemNames`, `itemNamesByKey`, `quotedNames`, `noteNames`, `externalIdNames`, `mentionNames`). Its fields say that name ("When Robert Hunter joined"). A label holds still while its row is typed in: it reads the saved words (`savedQuotedNames`) or the words it first had (`useSettledWords`). One person twice in a band is named by the years (`memberNames`) | `src/lib/data/labels/item-label.ts`; `src/components/admin/ui/settled-words.ts`; `memberNames` in `src/lib/bands/band-edits.ts` | `src/lib/data/labels/item-label.test.ts`; `src/components/admin/ui/settled-words.test.tsx`; `src/lib/bands/band-edits.test.ts`; `src/components/admin/no-numbered-labels.test.ts` (refuses a label built from an index) |
| Membership: who is in the lineup, who sang, which instruments a member shows (own, else recorded on the show, else the musician's defaults: `memberInstruments`) | `src/lib/membership/`, `src/lib/data/membership/` | `src/lib/membership/lineup.test.ts`; `tests/db/membership.test.ts` |
| A person's shows | `src/lib/people/appearances.ts` | `tests/db/public-bands.test.ts` |
| Where a person or a band appears, by role: the list card's groups in order (a person's four main groups always, with "none" when empty; a band's shows first, oldest first), each group's rows (a show by date and place, a song by title, a record that names this one), at most 200 rows a group; the main role in the kind line ("Person · taper": the group with the most links) and the role line ("Recorded 3 shows · 1978–1985 · no page text yet"; with no main role, the first group with a count, "Named in 2 records": `lineGroup`). A group of shows lists every show, private ones too; its count and years are of the counted shows, on the lists' Shows rules (`lineupShows`, `bandShows`, `taperShows`, `billShows`, in the counting module), and each row the count leaves out has a tag, "private" or "not counted" (`showTags`) | `src/lib/people/role-groups.ts`; `src/lib/data/people/role-groups.ts`, `src/lib/data/people/role-rows.ts`; UI `src/components/admin/record-editor/role-list.tsx` | `src/lib/people/role-groups.test.ts`; `tests/db/role-groups.test.ts`; `src/components/admin/person-editor/person-editor.test.tsx`; `src/components/admin/band-editor/band-editor.test.tsx` |
| A record's list card as groups of rows (a person's roles, a band's, place's or source's list): a group's title, count, rows listed and at most 200 rows shown (`foundGroup`, `groupCountWords`); a show row by its date, its place or band, and its tag (`showLines`, `showRows`, `showGroup`); the list under "About this …" (`GroupedList`) | `src/lib/records/list-card.ts`; `src/lib/data/shows/show-rows.ts`; UI `GroupedList` in `src/components/admin/record-editor/role-list.tsx` | `tests/db/role-groups.test.ts`; `tests/db/place-card.test.ts`; `tests/db/source-card.test.ts` |
| A place's list card (HSA-537): the kind line ("Place · theatre · part of Passaic, NJ"), "Hunter played here at N shows · years", "Shows here" (every show at the place and inside it, oldest first, with its band; the count and years on the places list's rule, `placeShows` in the counting module; a tag on each show the count leaves out) and the places inside | `src/lib/data/places/list-card.ts`; `placeShows` in `src/lib/data/counting/shows.ts`; words in `src/lib/data/wording/places.ts` | `tests/db/place-card.test.ts`; `src/components/admin/place-editor/place-editor.test.tsx` |
| A source's list card (HSA-537): the kind line ("Source · book"), "Cited for N facts · no text yet" (the sources list's count, `sourceCitationCounts`), and "Facts it supports": one row per citation, in groups by the kind of record it is on (`CITED_KIND_TITLES`), each named and linked as the delete review names a record (`namesOf`) | `src/lib/data/sources/list-card.ts`; words in `src/lib/data/wording/citations.ts` | `tests/db/source-card.test.ts`; `src/components/admin/source-editor/source-editor.test.tsx` |
| Bill lines: how an act relates to Hunter's act | `src/lib/bills/lines.ts`, `src/lib/data/bills/index.ts` | `src/lib/bills/lines.test.ts`; `tests/db/bill-lines.test.ts` |
| Text: Markdown and wikilinks on public pages | `src/lib/data/text/` (`render.ts`, `rewrite.ts`); `src/components/ui/public-text.tsx` | `tests/db/text.test.ts` |
| Search: which records a typed name or date finds, on public pages and in the admin top bar (`adminSearch`) | `src/lib/data/search/` (`matchNames`, `holdsName`, `parseDate`, `adminSearch`); in the browser, `holdsFolded` in `src/lib/fold-name.ts` | `tests/db/search.test.ts` |
| Lists: query, pages, the address of each view | `src/lib/lists/` | `src/lib/lists/lists.test.ts` |
| Tracking keys: `utm_*`, `fbclid`, `gclid`, `mc_cid`, `mc_eid` and `ref` never choose a view; a page ignores them, with no redirect (`isTrackingKey`, `withoutTracking`) | `src/lib/lists/tracking.ts` | `src/lib/lists/tracking.test.ts` |
| Stored show list on the plain public server (HSA-614, HSA-632): only with `PUBLIC_SERVER_STORE_PAGES=on` (off by default: no store hides a slow read before the design and the reads are done, and off rules the store out when hunting a bug). One built card list (`listEveryShowCard` and the cards' HTML) serves `/shows` and every date address; it is built once and used until the archive last changed (`lastAppliedChange`: the newest applied save, one indexed lookup); built once more 30 s after a change, for a slow save that committed late; requests at the same moment share one building. Each request draws its own page around it (the head, the filter row and which cards are hidden), and the server puts the cards' HTML in the page's slot (`withStoredHtml`); the page is the same with the store on and off. The store holds one part per kind, never one per address. A request with a session cookie or a Bearer token never gets a stored part, and a part built for it is never stored | `src/public-server/stored-parts.ts`; `src/public-server/stored-list.tsx` (`showListPage`); `withStoredHtml` in `src/public-server/server.tsx`; `src/lib/data/changes/last-change.ts`; the setting in `src/public-server/settings.ts` | `src/public-server/settings.test.ts`; `src/public-server/stored-parts.test.ts`; `src/public-server/server.test.ts`; `tests/db/plain-shows-stored-list.test.ts` |
| Admin record steps: a record's previous and next records in the index it was opened from, with the index's address. Every open of a show runs it, so it reads only what the sort and the search compare (`shownShowIds`), never the index's rows | `src/lib/data/index-steps.ts` (`indexSteps`); `shownShowIds` in `src/lib/data/shows/index-order.ts`; `stepHref` in `src/lib/admin-index.ts` | `tests/db/show-index-order.test.ts` (the grid's order for every sort and chip; the reads); `tests/db/admin-list-filters.test.ts`; `src/lib/admin-index.test.ts`; `tests/e2e/admin-record-header.spec.ts` |
| Admin link and its loading bar: the one link of the admin. It never loads its page before the tap, and shows the public site's loading bar from the tap until the page is there (`RecordLoading` keeps it on). `KeptDraftLink`, which saves the draft and loads the page afresh, shows none | `src/components/admin/ui/admin-link.tsx` (`AdminLink`); `src/components/admin/ui/loading-bar.tsx` (`LoadingBar`) | lint (a plain Next.js link is refused in the admin); `src/components/admin/ui/admin-link.test.tsx`; `tests/e2e/admin-show-open.spec.ts` |
| Admin index grid and filter chips: one white card, the column names on the pale strip, one grid template for the header and every row (`gridTemplate`), 44 px rows, numbers right-aligned in tabular figures, the progress cell (a bar and "N of M"), the row last opened in its band's tint; above it the title, the chips (a raised choice, a filter in force in its tint with ✕, a dashed filter not in force) and the count of the rows shown; the grid's state in the address and the session (`useIndexAddress`), the rows the search, the chips and the sort keep (`useShownRows`), and the band chip (`bandGroupChip`). Every index uses them. HSA-548: every row in one grid, no pager; the rules of the search (accents and case ignored), the chips and the sort of each index (`GridSpec`: `SHOW_GRID`, `entityGrid`), the headings that sort (`aria-sort`), the search box with its × (`GridSearch`), and the grid that scrolls in its card at 900 px and wider (`GridScroll`; on a Changes or Settings page, `JobFrame`). The five catalogue lists share one frame (`CatalogueFrame`, `useCatalogueRead`) and its cells (the name with its tags and a band's dot, a year, the "Written" or "None" page text pill) | `src/components/admin/index/index-grid.tsx` (`IndexGrid`, `ProgressCell`, `GridScroll`), `src/components/admin/index/filter-chips.tsx` (`FilterChips`), `src/components/admin/index/index-address.ts`, `src/components/admin/index/index-parts.tsx` (`GridSearch`); `src/lib/lists/grid.ts`, `src/lib/shows/index-grid.ts`, `src/lib/entity-grid.ts`; `src/components/admin/catalogue/catalogue-frame.tsx`, `src/components/admin/catalogue/record-cells.tsx` | `src/components/admin/index/index-grid.test.tsx`; `src/components/admin/index/filter-chips.test.tsx`; `src/lib/lists/grid.test.ts`; `src/components/admin/show-list/shows-index.test.tsx`; `src/components/admin/catalogue/songs-index.test.tsx`; `src/components/admin/catalogue/entity-index.test.tsx`; `tests/db/admin-list-filters.test.ts` (the grid's chips agree with the server's filters); `tests/db/admin-index-load.test.ts`; `tests/e2e/admin-indexes.spec.ts` |
| Admin record header: type, name, band stripe, Back, previous and next, the one ⋯ menu. On a work, a work's lyric page, a person, band, place or source the kind, name, colour and Back are in the list card's header, and the name, steps and ⋯ menu in the panel header | `src/components/admin/ui/record-shell.tsx` (`RecordShell`: list card and panel header); `src/components/admin/ui/record-header.tsx` (`recordMenuItems`; `RecordHeader` for the show and a new record) | `src/components/admin/ui/record-header.test.tsx`; `src/components/admin/record-editor/editor-form.test.tsx`; `src/components/admin/lyrics-editor/lyrics-editor.test.tsx`; `tests/e2e/admin-record-header.spec.ts` |
| Admin record shell: a list card (filled header in the band's colour, Hunter's gold or the sand facts tint; the "About this …" row, a button where the list's rows open in the same panel, or plain words that say why it waits; the screen's list) and a detail panel (header, open cards on the panel ground, the save bar at its foot, a drawer over it). The show's list card: the band and the bill ("Comfort · opened for Big Band": `editedShowBill`, `showCardKind`), the date, the place, then the setlist with a segue switch on every row | `src/components/admin/ui/record-shell.tsx` (`RecordShell`, `Card`, `CardGrid`); `RecordFrame` in `src/components/admin/record-editor/record-frame.tsx`; the show's `ShowEditor` in `src/components/admin/show-editor/show-editor.tsx`; `SaveBar` with `place="panel"` in `src/components/admin/save-bar.tsx`; `LabelsAbove` in `src/components/admin/ui/compact.tsx`; the cards' notes in `src/lib/data/wording/record-groups.ts` (`countNote`); `editedShowBill` in `src/lib/bills/lines.ts`; `showCardKind` in `src/lib/data/wording/shows.ts` | `src/components/admin/record-editor/editor-form.test.tsx`; `src/components/admin/work-editor/work-editor.test.tsx`; `src/components/admin/show-editor/show-editor.test.tsx`; `src/lib/bills/lines.test.ts`; `src/lib/data/wording/shows.test.ts`; `tests/e2e/admin-record-shell.spec.ts` |
| Show cards of a list: one card for the shows index, the filtered list, a year page, a band page and the home page (HSA-585): a header strip in the band's tint, then the show page's own Complete view lines and numbered notes (`cardSetLine`, `NoteList` with `look="card"`), built from the show page's sets (`buildShowSets`, shared with the show page) | `src/lib/data/public/cards.ts`, `src/lib/data/public/card-sets.ts`, `src/lib/data/public/show-sets.ts`; UI `src/components/ui/show/timeline-card.tsx` | `tests/db/home.test.ts`; `tests/db/show-cards.test.ts`; `src/components/ui/show/timeline-card.test.tsx`; `tests/e2e/public-year-timeline.spec.ts` |
| Timeline cards (HSA-601): a page that draws `TimelineCard` alone reads only what the card draws (`PublicTimelineCard`), in eleven plain SQL queries with flat rows, for any number of shows. A segment names its work and tune by ID; each work comes once, with its default singers (`cardWorksSql`, HSA-622). A record's flag is tested once, as a column of a materialized step, never as a lateral subquery per joined row (HSA-622: 45 ms against 15 ms for 9,400 segments). A read of what hangs on the segments (vocal entries, notes, quotes, lineup) takes the show IDs and tests only its own rows against the public segments (`publicSegment`), never a list of thousands of segment IDs; each read starts as soon as the rows it needs are in (HSA-630). Every row passes the visibility module's SQL filters (`visibleSql`, `visibleWithinSql`, `publicNoteSql`); the rows then go through the show page's builders (`buildShowSets` with `showLines: false`, `buildShowSetlist` with `stageTalk: false`) and the counting module's marks (`cardMarkOf`). No rule is decided in the folder. A page that draws more (the shows that weren't) keeps the full card read (`getShowCards`) | `src/lib/data/cards/` (`getTimelineCards`, which reads the rows, `readCardRows`, then builds the cards, `buildTimelineCards`; the queries in `queries.ts`, the row shapes in `rows.ts`) | `tests/db/timeline-cards.test.ts`; `tests/db/year-timeline.test.ts`; `tests/db/shows-cards-unchanged.test.ts` |
| Record page frame, with its foot section "Written about" (shared with the show page) | `src/components/ui/record/record-page.tsx`; `src/components/ui/record/written-about.tsx` | `tests/e2e/public-bands.spec.ts` |
| A record page on the plain public server (HSA-609): one route for every kind (`recordPageRoute`). It draws the page's shared component only when `resolve` gives a record of the kind at that address, and only for the query keys the page reads (its table's `sort` and `dir`); an old address, a merged, deleted or private record, a 404 and any other key go to Next.js | `src/public-server/record-route.tsx` | `tests/db/plain-song-pages.test.ts`; `tests/db/plain-place-pages.test.ts`; `tests/db/plain-people-band-pages.test.ts` |
| The place list and the place page (HSA-610): their metadata, reads, JSON-LD and HTML, drawn the same by Next.js and the plain public server. The list is the instant table's island (`InstantTable`), with the countries above it. The shows table is an island built from the show lines' plain data (`PlaceShowTable`), so it sorts in place | `src/components/ui/place/places-page.tsx` (`placesPageMetadata`, `PlacesHeader`, `PlaceList`); `src/components/ui/place/place-page.tsx` (`PlaceArticle`, `placePageMetadata`); `src/components/ui/place/place-show-table.tsx`; `src/public-server/place-routes.tsx` | `tests/db/plain-place-pages.test.ts` (the same HTML inside `<main>` and the same head as Next.js, the requests left to Next.js); `src/public-server/browser/place-islands.test.tsx` |
| The people list, the person page, the band list and the band page (HSA-611): their metadata, reads, JSON-LD and HTML, drawn the same by Next.js and the plain public server. The people list's form is an island (`PersonListForm`): a plain GET form with no script, and with a script it applies each change (`useLiveForm`), a full page load on the plain server. The person page's shows table is an island built from the appearances' plain data (`PersonShowTable`), so it sorts in place. The band pages have no island of their own | `src/components/ui/person/people-page.tsx` (`peoplePageMetadata`, `PeopleHeader`, `PeopleList`); `src/components/ui/person/person-list-form.tsx`; `src/components/ui/person/person-page.tsx` (`PersonArticle`, `personPageMetadata`); `src/components/ui/person/person-show-table.tsx`; `src/components/ui/band/bands-page.tsx` (`bandsPageMetadata`, `BandsHeader`, `BandList`); `src/components/ui/band/band-page.tsx` (`BandArticle`, `bandPageMetadata`); `src/public-server/person-routes.tsx`; `src/public-server/band-routes.tsx` | `tests/db/plain-people-band-pages.test.ts` (the same HTML inside `<main>` and the same head as Next.js, the requests left to Next.js); `src/public-server/browser/person-islands.test.tsx` |
| The text pages (HSA-612): `/about`, `/credits`, `/contact`, `/guides/<slug>`, `/shows-that-werent` and `/gone`, their metadata and HTML drawn the same by Next.js and the plain public server, with no island of their own. The plain server draws a guide page only when `resolve` gives a public guide page at the address; an unknown or private slug (404) and `/guides/about` (301) go to Next.js. `/gone` answers 200 on both: only the proxy sends it with 410 | `src/components/ui/text-pages/` (`aboutPageMetadata`, `AboutArticle`, `creditsPageMetadata`, `CreditsArticle`, `contactPageMetadata`, `ContactArticle`, `showsThatWerentMetadata`, `ShowsThatWerentArticle`, `guidePageMetadata`, `GuideArticle`, `GONE_METADATA`, `GoneBody`); `src/public-server/text-routes.tsx` | `tests/db/plain-text-pages.test.ts` (the same HTML inside `<main>` and the same head as Next.js, no script, the requests left to Next.js) |
| The tapes page, "Tapes we're looking for" (HSA-627): its metadata (only the setlist list is indexed), its read and its HTML, drawn the same by Next.js and the plain public server for both lists. The title and the introduction are the guide page `tapes-wanted` (a root guide page, `ROOT_GUIDE_SLUGS`, so `/guides/tapes-wanted` answers 301); with none, only the fixed title. The count line, the toggle (a plain link to the other list's address, with its count), the shows by year (the heading links to the year page) as slim rows with the setlist's count or "No setlist known", and the public note under its row. No island. The page is in the site map | `src/components/ui/text-pages/tapes-wanted-page.tsx` (`tapesWantedMetadata`, `TapesWantedArticle`); the words in `src/lib/data/wording/tapes-wanted.ts`; `TAPES_WANTED_ROUTE` in `src/public-server/text-routes.tsx` | `tests/db/plain-tapes-wanted.test.ts`; `src/lib/data/wording/tapes-wanted.test.ts` |
| The home page and the search page (HSA-613): their metadata, reads and HTML, drawn the same by Next.js and the plain public server. The "Search again" box is the header box's island (`search-box`): a plain GET form to `/search` with no script. The home page has no search box, examples or pill row of its own and loads no island besides the site frame's. The found shows of a search are an island (`FoundShows`) that narrows its rows in place. The newsletter form is a plain form. The plain server draws `/` for any query, and `/search` with no key but `q` (`searchText` reads it); any other key goes to Next.js | `src/components/ui/home/home-page.tsx` (`homePageMetadata`, `HomePage`); `src/components/ui/search/search-page.tsx` (`searchPageMetadata`, `searchText`, `SearchArticle`); `src/public-server/home-routes.tsx` | `tests/db/plain-home-search.test.ts` (the same HTML inside `<main>` and the same head as Next.js, the islands each page loads, the requests left to Next.js); `src/public-server/browser/home-search-islands.test.tsx` |
| The song list and the song page (HSA-609): their metadata, reads, JSON-LD and HTML, drawn the same by Next.js and the plain public server. The list is an island (`InstantTable`) that filters, switches tabs and sorts in place; the plain server draws it for every key the list reads. The performances table is an island built from the performances' plain data (`PerformanceTable`), so it sorts in place | `src/components/ui/song/songs-page.tsx` (`songsPageMetadata`, `SongsHeader`, `SongList`); `src/components/ui/song/song-page.tsx` (`SongArticle`, `songPageMetadata`); `src/components/ui/song/performance-table.tsx`; `src/public-server/song-routes.tsx` | `tests/db/plain-song-pages.test.ts` (the same HTML inside `<main>` and the same head as Next.js, the requests left to Next.js); `src/public-server/browser/song-islands.test.tsx` |
| The show page (HSA-605): its metadata, the reads each view needs, its JSON-LD and its HTML, drawn the same by Next.js and the plain public server. Each server reads the show and picks the view; the plain server draws the Complete and the Verbose view and leaves the rest to Next.js (`plainShowView`) | `src/components/ui/show/show-page.tsx` (`ShowArticle`, `showPageMetadata`); `src/public-server/show-route.tsx` | `tests/db/plain-show-page.test.ts` (the same HTML inside `<main>` and the same head as Next.js) |
| The date addresses (HSA-603, HSA-631): `/shows/<period>` for a year, a month, a day or a range is the one show list, every card, with only the period's shows showing; the server draws that style, so it works with no script. Its head follows the address: the title ("Shows in 1978", "Shows from 1977 to 1979"), the description and the canonical address (`showsPageMetadata`); only a plain year is indexed. Its breadcrumb JSON-LD (`PeriodCrumbs`). The same on Next.js (its internal `/years/<period>` route) and the plain public server. The plain server draws the page only when `resolve` gives the period, as `src/proxy.ts` asks it; another way to write a period answers one 301 to its own address (`1977--1979` to `1977-1979`); a show, a 410 and a 404 go to Next.js | `src/components/ui/show/shows-page.tsx` (`ShowsBody`, `showsPageMetadata`, `PeriodCrumbs`); `src/public-server/period-route.tsx`; `src/lib/data/addresses/resolve.ts` | `tests/db/plain-period-page.test.ts` (each address's shows with no script, its head, the same HTML inside `<main>` as Next.js); `tests/db/addresses.test.ts` |
| The shows page (HSA-608): its metadata (only the plain `/shows` is indexed) and its header, the same on both servers. Next.js lists the shows as slim rows; the plain public server draws every listed show as the year page's full card, by year, read in one pass (`listEveryShowCard`), under the pill row's island (`FilteredCards`), which hides cards and empty years in place by the year page's rule (`hiddenCardsStyle`). The plain server draws only an address whose filters the pills apply in place (`drawsInPlace`: the parser's own keys, `SHOW_LIST_KEYS`, no `page`, no filter that chooses the shows, no `periodRedirect`); Next.js answers the rest | `src/components/ui/show/shows-page.tsx` (`showsPageMetadata`, `ShowsHeader`, `EveryShowCards`, `ShowsBody`); `src/components/ui/show/filtered-cards.tsx`; `hiddenCardsStyle` in `src/lib/shows/show-filters.ts`; `listEveryShowCard` in `src/lib/data/public/show-list.ts`; `src/public-server/shows-route.tsx` | `tests/db/plain-shows-page.test.ts` (each card the same HTML as its year page's, Next.js's head, the requests left to Next.js); `src/components/ui/show/filtered-cards.test.tsx` |
| Islands (HSA-606): a client component a public page needs in the browser is marked once with `island(kind, Component)`; its props are plain JSON. Next.js draws it as any client component. The plain public server draws its HTML as a root of its own, marks it (`data-island`), writes its props as JSON after it and loads its kind's browser bundle, which hydrates only that element. The page's head lists every file of its bundles, the shared chunks too, once each as `<link rel="modulepreload">` (HSA-619), so the browser fetches them at once; the build gives each kind's files (`islandFiles`). A page with no island sends no React. Every content part (cards, setlists) stays server HTML outside the island. The show list's pill row is the first island | `src/components/ui/island.ts` (`island`, `ISLAND_KINDS`); the plain server's `src/public-server/stubs/island.tsx`; the browser side in `src/public-server/browser/` (`hydrateIslands`, one entry per kind in `src/public-server/browser/islands/`); built by `scripts/public-server/build.ts`, each kind's files by `src/public-server/island-files.ts` | `src/public-server/browser/island-start.test.tsx`; `src/public-server/island-preload.test.tsx`; `src/public-server/island-files.test.ts`; `tests/db/plain-period-page.test.ts`; `tests/db/plain-show-page.test.ts` (no script but the islands', the preloads and the loading bar) |
| The loading bar (HSA-619): every page of the plain public server loads one small script. A plain left click on a link to another page of the site (no keys held, no `target`, not a download, not a `#` link inside the page, not handled by a script) shows a 3 px dark-gold bar at the top that grows slowly; still and full width with reduced motion; cleared on `pageshow`. It never stops or changes the move. No script: no bar | `src/public-server/browser/loading-bar.ts` (`startsPageLoad`, `watchLinks`); entry `loading-bar-start.ts`; linked in `src/public-server/plain-document.tsx` | `src/public-server/browser/loading-bar.test.tsx` |
| The viewer's role on a public page (HSA-419, HSA-619): one `/api/viewer` request per page path, shared by every part that needs it | `src/components/ui/use-viewer-role.ts` (`useViewerRole`, `viewerRole`) | `src/public-server/browser/curator-islands.test.tsx` |
| The router parts of an island (HSA-606): the address's query (`useAddressQuery`) and path (`useAddressPath`), going to another page (`useGoTo`), and reading the page again at another query (`useReloadAt`, HSA-609). Next.js gives them from `next/navigation`; the plain server's browser bundles read `location.pathname` and `location.search`, follow Back and Forward inside the page (the path too: the show list writes its date span as the path, HSA-631) and go with `location.assign` (`location.replace` to read again). A filter writes the address, path and query, with `history.replaceState` (`useAddressFilter`). An island imports these, never `next/navigation` | `src/components/ui/page-address.ts`; browser version `src/public-server/browser/page-address.ts` | `src/public-server/browser/island-start.test.tsx`; `src/public-server/browser/song-islands.test.tsx`; `src/public-server/browser/person-islands.test.tsx` (`useLiveForm`); `src/components/ui/show/filtered-cards.test.tsx` |
| The fields of an address as a page's `searchParams` (`paramsOf`): every key with all its values | `src/lib/lists/query.ts` | `tests/db/plain-period-page.test.ts`; `src/components/ui/show/filtered-cards.test.tsx` |
| Guide pages in the admin (HSA-629): the list (title, address name, who sees it by the visibility rule), "New guide page" (a title and an address name with the slug rule, free, never the import rules page's; it starts not public, with no text), and the editor (title, the public switch, the text in the page text's editor). A save is one update with only the changed fields, through the shared save; the import rules page never sends its public mark. The public pages read the stored page on each request, so a save shows at once | `src/lib/guide-pages/edits.ts` (`buildGuidePageEdits`, `readNewGuidePage`, `newGuidePageEdits`); `listGuidePagesForAdmin`, `getGuidePageEditData` in `src/lib/data/guide-pages.ts`; `src/lib/data/guide-page-create.ts`; UI `src/components/admin/guide-page-editor.tsx`, `src/components/admin/new-guide-page-form.tsx` | `src/lib/guide-pages/edits.test.ts`; `tests/db/guide-page-editor.test.ts` |
| Pages with real content: the menu and the sitemap | `src/lib/data/menu/index.ts` | `tests/db/menu.test.ts` |
| Page metadata and structured data | `src/lib/seo/page-metadata.ts`, `src/lib/json-ld.ts`, `src/components/ui/json-ld-blocks.tsx` | `src/lib/seo/page-metadata.test.ts`; `src/lib/json-ld.test.ts` |
| Public records: one read per kind, once per request | `src/lib/data/public/` | `tests/db/membership.test.ts` |
| Save rules: each rule once, which records break it | `src/lib/data/rules/index.ts` (`SAVE_RULES`, `checkRules`, `ruleReport`) | `tests/db/save-rules.test.ts` |
| Vocal entries: the same person, role and part twice is refused (save rule 37), and the same default singer twice on a work (rule 38); any number of leads is allowed | `src/lib/data/rules/vocal-rules.ts` (`duplicateVocals`, `duplicateWorkSingers`, `sameVocalEntry`) | `tests/db/save-rules.test.ts`; `src/lib/shows/draft-vocals.test.ts` |
| A source's content row names a version of its own work, or none (save rule 39) | `src/lib/data/rules/work-rules.ts` (`contentVersionWork`) | `tests/db/save-rules.test.ts` |
| Citation aspects and citing one fact | `src/lib/citations/aspects.ts`, `src/lib/citations/cite.ts` | `src/lib/citations/aspects.test.ts`; `src/lib/citations/cite.test.ts` |
| One cite form on every record, and the one builder of a record's notes, mentions, citations and outside IDs (the show editor and the five record editors). A record is found by name, a recording by its show's date; no admin form asks for an ID | `src/components/admin/citations/cite-form.tsx`, `src/components/admin/record-editor/record-cite.tsx`; `src/lib/records/record-panel.ts` (`panelChanges`), `src/lib/records/record-edits.ts`; `src/lib/recordings/show-date-query.ts`, `src/lib/data/recording-search.ts` | `src/components/admin/record-editor/record-cite.test.tsx`; `src/lib/records/record-edits.test.ts`; `src/components/admin/no-typed-ids.test.ts` |
| The shared save: preview, apply, undo | `src/lib/data/changes/` (`write-edits.ts`, `preview.ts`, `apply.ts`, `undo-items.ts`, `admin-save.ts`) | `tests/db/admin-save.test.ts`; `tests/db/undo.test.ts` |
| Hunter's key never changes or moves | `src/lib/people/hunter.ts`; `checkHunterKey` in `src/lib/data/changes/write-edits.ts` | `tests/db/person-band-editors.test.ts` |
| Change lines, show history, recently added | `src/lib/data/changes/recent.ts`, `src/lib/data/shows/edit-history.ts`, `src/lib/data/changes/added.ts` | `tests/db/mcp-find-and-list.test.ts`; `tests/db/show-history.test.ts` |
| What waits for the admin (the Changes count on the top bar's menu) | `src/lib/data/admin-counts/index.ts` | `tests/db/admin-counts.test.ts` |
| Server drafts and the review step | `src/lib/data/drafts/index.ts`; `src/components/admin/drafts/` | `tests/db/review-step.test.ts`; `tests/db/proposal-copy.test.ts` |
| One draft for a show and its lyric pages | `src/lib/drafts/joined.ts` | `src/lib/drafts/joined.test.ts` |
| Editor panel: notes, citations, outside IDs, page text | `src/lib/records/panel-edits.ts`, `src/lib/data/records/panel.ts` | `tests/db/editor-mcp-sync.test.ts` |
| Editor reads: one read of a record, with its `rev` | `src/lib/data/works/edit.ts`, `src/lib/data/people/edit.ts`, `src/lib/data/bands/edit.ts`, `src/lib/data/places/edit.ts`, `src/lib/data/sources/edit.ts`, `src/lib/data/shows/edit.ts` | `tests/db/work-editor.test.ts`; `tests/db/show-editor.test.ts` |
| Work on a source: one `SourceWork` row from either editor | `src/lib/sources/source-work-values.ts` | `src/lib/works/work-edits.test.ts` |
| Lyrics read: a work's lyric state, which rows use a record | `src/lib/data/lyrics/read.ts`, `src/lib/data/lyrics/uses.ts` | `tests/db/mcp-lyrics.test.ts` |
| Lyric page draft, passage labels, promotion, rendition to variant | `src/lib/lyrics/`; builders in `src/lib/data/compound/lyrics.ts` | `tests/db/lyrics-editor.test.ts`; `tests/db/promote-variants.test.ts`; `tests/db/rendition-to-variant.test.ts` |
| Recording import: which archive item is which recording of which show | `scripts/recordings/import-plan.ts` (`planRecordings`) | `scripts/recordings/import-plan.test.ts`; `tests/db/import-recordings.test.ts` |
| A recording's link labels: an archive item by its name, its 24-bit copy as "FLAC 24". The Live Music Archive ID and etree ID in a recording's Details (HSA-553): the first kept outside ID of each system, in the same draft as its ⋯ panel; an empty field removes it | `src/lib/recordings/archive-links.ts`, `src/lib/recordings/recording-ids.ts` | `src/lib/recordings/archive-links.test.ts`; `src/lib/recordings/recording-ids.test.ts`; `tests/e2e/admin-show-fixes.spec.ts` |
| Source of truth: a marked database is never emptied by the import | `src/lib/data/source-of-truth/marker.ts` | `tests/db/source-of-truth.test.ts` |
| How sure: the four levels and their one wording ("Not known"); the fact line, with the how-sure word and its keyboard menu | `src/lib/certainty.ts`; `src/components/admin/ui/fact-line.tsx` | `src/lib/certainty.test.ts`; `src/components/admin/ui/fact-line.test.tsx` |
| Colour roles of the admin: the sand ground, white cards with the soft shadow, gold for Save only, one colour and tint for each state (doubt, unsaved, proposed, not public, delete, source in hand), a card heading tint for each kind of information (how it was played, words sung, notes, sources, facts), the selected and changed row; the sizes of buttons, fields and chips | tokens in `src/app/globals.css`; `src/lib/colour-roles.ts` (`STATE_ROLES`, `KIND_ROLES`); classes in `src/components/admin/ui/styles.ts`; shown on the admin design page (`src/components/admin/ui/facts-gallery.tsx`, `src/components/admin/ui/warm-cards-gallery.tsx`) | `src/app/colour-roles.test.ts`; `src/components/admin/design-gallery.test.tsx` |
| Citing in the right panel (HSA-539): the one way the cite form opens, by a fact, from a ⋯ menu or for ticked rows. The form takes the panel's place ("‹ Back to the …", a "Supported by" card with chips, "Details, all optional", a foot with "Add the citation"); the cards stay mounted and hidden, and come back on Back, Cancel, Escape or an add. No popover. The source in hand and its 44 px blue bar with "Put it down" | `src/components/admin/citations/cite-panel.tsx` (`CitePanel`, `CitingProvider`, `CitingSwap`, `CitingArea`), `cite-mark.tsx`, `source-in-hand.tsx`; the record shell holds the place | `src/components/admin/citations/cite-panel.test.tsx`; `src/components/admin/place-editor/place-editor.test.tsx`; `tests/db/place-source-editors.test.ts` |
| The one record picker (the picked record as a link with ×, "None" in grey, search in place, lately picked first, "+ New <kind>: <text>" where the draft can make one, else a one-line comment at the call site; the recording picker and the picker of a list the draft holds, a passage or a version, draw the same line; no `<select>` picks a record by name) | `src/components/admin/record-picker.tsx`, `src/components/admin/recording-picker.tsx`, `src/components/admin/ui/choice-picker.tsx`, `src/components/admin/ui/picker-line.tsx`, `src/components/admin/ui/recent-picks.ts` | `src/components/admin/record-picker.test.tsx`; `src/components/admin/ui/choice-picker.test.tsx`; `src/components/admin/ui/recent-picks.test.ts` |
| The one row pattern of a list in a record (summary opens fields in place, one row at a time; one ⋯ menu with the row's own actions, Cite this row, its notes, mentions and changes, Delete, so a row never has a second ⋯; in an ordered list, a drag handle and ↑ ↓ buttons (44 × 40 px) on every row, a drag that only its own list takes, and Alt+↑/↓ on the summary or the handle; a row that differs from the draft's saved record has the unsaved fill and a green dot; the quiet "+ Add a <thing>" button) | `src/components/admin/ui/list-row.tsx` (`RowList`, `ListRow`); the add button is `ListButton` in `src/components/admin/record-editor/controls.tsx` | `src/components/admin/ui/list-row.test.tsx` |
| Admin modal | `src/components/admin/ui/modal.tsx` | `tests/e2e/admin-modal.spec.ts` |
| Close button of every pop-up box: place, size and label | `src/components/admin/ui/close-button.tsx` | `src/components/admin/ui/close-button.test.tsx` |
| The way out of every add or edit box (HSA-555): Cancel and an × side by side (`CancelClose`), which close the box without saving and drop what it added. A search line has them (`PickerLine`); a row the draft added has them beside its ⋯ and they drop the row (`ListRow`: a row marked "new", or `added`; a list with no row keys tracks its added rows with `useAddedRows`, never by place); so do "Add a set", a list page's add and edit forms, "Tick a variant", a new version or variant on the lyric page, and the opened page text | `src/components/admin/ui/cancel-close.tsx`; `src/components/admin/ui/picker-line.tsx`; `src/components/admin/ui/list-row.tsx`; `src/components/admin/ui/added-rows.ts` | `src/components/admin/ui/list-row.test.tsx`; `src/components/admin/record-picker.test.tsx` |
| The text editor of page text and notes, the Public/Private switch, the `[[` suggestions and the check of links that match no record; the page text's short toolbar (B, I, "Link a record", "Paste long text", Preview) and its card, the largest of a person's or band's panel, with "Public ▾" in its strip (HSA-536; the show's "Page text and notes" card too, HSA-555: `PublicChoice`) | `src/components/admin/ui/text-editor.tsx`, `text-editor-links.tsx`, `text-editor-toolbar.tsx`, `visibility-switch.tsx`; `src/lib/records/wikilink-text.ts`, `src/lib/records/text-marks.ts`; `PageTextCard` in `src/components/admin/record-editor/panel-text.tsx`; `linkSuggestions` in `src/lib/data/text/suggest.ts`, `unmatchedLinks` in `src/lib/data/text/render.ts` | `src/components/admin/ui/text-editor.test.tsx`; `src/lib/records/wikilink-text.test.ts`; `src/lib/records/text-marks.test.ts`; `src/components/admin/person-editor/person-editor.test.tsx`; `tests/db/text-links.test.ts` |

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
  type the slug of a work, person, place, band or source, never a show's; the shared save checks
  its form and that it is free. Public pages read the stored slug. A changed slug keeps the old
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
- Before cutover (the day the new app takes live traffic), a change may be one step. (review: R8)
- After cutover every change is additive, in two deploys (expand, then contract), because old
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
  `<a href>`. (test: `tests/e2e/seo.spec.ts` reads a show, a song and a year page with JavaScript
  off; `src/public-server/plain-document.test.tsx` opens the plain server's menu with no script;
  `tests/db/plain-show-page.test.ts` reads the plain show page's content and follows its links;
  `tests/db/plain-song-pages.test.ts` reads every song row and performance with no script;
  `tests/db/plain-place-pages.test.ts` reads every place row and show with no script;
  `tests/db/plain-people-band-pages.test.ts` reads every person, band, show and member with no
  script; review: R9)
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
    "(sung by …)" for screen readers. (test: `tests/e2e/public-show.spec.ts`)
- Colours and fonts come only from the tokens in `src/app/globals.css`. Text reaches 4.5:1, bars
  and borders 3:1. The serif is for headings only. (test: `src/app/band-colors.test.ts`)
- A new public page gets e2e tests at phone, tablet and desktop widths, with `checkPage`
  (`tests/support/public-page.ts`). (test)
- Public pages use the shared parts in `src/components/ui/` (`Card`, `Pill`, `DataTable`,
  `BandHero`, `Breadcrumbs`, `SectionHeading`, `TITLE_LINK`) and draw no copy of them. (test:
  `src/components/ui/shared-parts.test.tsx`; the copy detector)
- In the admin, remove, clear and delete are icon buttons (`IconAction`): × takes something off a
  line, a trash icon deletes a record. The full words are the accessible name and the tooltip.
  Never a text link or text button for these. (review: R9)
- A row of a list in an admin editor card is one wrapping line, at least 48 px high (`ROW_LINE`,
  `src/components/admin/record-editor/row-more.tsx`). The row's less-used fields open in place from
  its summary, and its one ⋯ menu holds Move, Cite and Delete (`ListRow`,
  `src/components/admin/ui/list-row.tsx`). Every kind of record opens in the one `RecordFrame`, a new record too.
  (test: `tests/e2e/admin-person-band-editors.spec.ts`; review: R9)
- An overlay that asks the curator to finish something is the shared `Modal`. A row's delete
  confirm stays inline beside its row. (test: `tests/e2e/admin-modal.spec.ts`)
- Every box that opens over or beside the page (a flow panel, a record panel, the modal, a
  drawer, and any other pop-up panel) has the one `CloseButton` in its top-right corner: a 44 px
  target that reads "Close: <the box's title>". Escape closes the box too. A menu is not a box: it
  closes on Escape or a choice and has no ×. The cite form is not a box either: it takes the
  panel's place and goes with "‹ Back to the …" or Escape (`CitePanel`). A drawer's id is an exported
  capitals constant that its button names in `aria-controls`. (test:
  `src/components/admin/ui/close-button.test.tsx` reads every `role="dialog"` and every drawer of
  the admin)
- Page text, every note and the stored text of a source use the one `TextEditor`. Who sees a note
  is the one `VisibilitySwitch` ("Private", "Public"); the record keeps its own visibility. (test:
  `src/components/admin/ui/text-editor.test.tsx`)
- A box that picks a record is the shared `Combobox`. A box that filters a list is a form with
  `useLiveForm`, so the address keeps every choice and the form works with no JavaScript. A list
  the browser filters with no request is the shared `InstantTable` (HSA-443): it keeps its state in
  the address with `history.replaceState`, and the server renders the same view first. An admin
  index is such a list too: its grid (`useIndexAddress`, `GridSearch`) loads every row once. Every
  admin search box has a × while it holds text; the × and Escape clear it. (test:
  `tests/e2e/search-boxes.spec.ts`, `tests/e2e/admin-search-boxes.spec.ts`,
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
- A list longer than 200 rows is cut into pages, except an instant list: one table that the
  browser filters and sorts (`InstantTable`, `src/lib/lists/instant.ts`; the song and place
  lists). Its rows stay lean (a name, its link, numbers), and its PR gives the page's HTML size.
  (review: R9; `tests/e2e/instant-lists.spec.ts`)

A page that misses a budget gives its reason in the pull request.

## 9. Checks before a pull request

```bash
npm run build      # type check, lint (no warnings), copy detector, production build, plain public server
npm test           # unit, component, then database tests (needs the test database)
npm run test:e2e   # when pages change
```

All must pass. Which tests a change needs: [TESTING.md](TESTING.md). Agent runs run only the
browser specs their change adds or touches (`npx playwright test <files>`). CI runs the browser
suite on a pull request that changes page content, and on `main` after every merge: public pages at
phone, tablet and desktop, the admin at landscape tablet. A flaky test is quarantined, not retried
until it passes ([TESTING.md](TESTING.md)).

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
- No public page, frame or footer imports a module that reaches the session (`@/lib/current-user`,
  `@/auth`, `next-auth`). The one exception is the show page's Sources view check. (test:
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
  (`src/lib/mcp/self-apply.ts`). Staging sets it; prod leaves it out, and the user applies the
  preview in the admin by its number. A call has no cap on its edits; `MAX_LIVE_PREVIEWS` caps the
  open previews. (test: `tests/db/agent-self-apply.test.ts`)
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
  `src/components/admin/index/`. An index on the grid (`IndexGrid`) takes its columns from one
  constant, so the header and every row share one template. No list sits beside a record. The index holds
  every row, with no pager, and filters and sorts them in the browser (HSA-548). It keeps its
  search, chips and sort in the address. A record opened from it carries them, and its
  "Back to <list>" link returns with `at`, the row to scroll to. Only `src/lib/admin-index.ts` builds
  these addresses. (test: `src/lib/admin-index.test.ts`, `tests/e2e/admin-indexes.spec.ts`)
- Every record page has one header and one `SaveBar`. A new record uses `RecordHeader` and the
  bar at the window's foot. The record types and the lyric page use the record shell:
  the panel header and the bar at the panel's foot (`place="panel"`). The header holds the
  record's only previous and next links, from `indexSteps`, and its only ⋯ menu. An editor adds
  no buttons or menus of its own to the header. (test: `tests/e2e/admin-record-header.spec.ts`)
- "Back to <list>" and previous and next wait while the record has unsaved changes. (test:
  `tests/e2e/admin-record-shell.spec.ts`)
- A work, person, band, place or source page is one `RecordShell` (via `RecordFrame`): the list
  card on the left, the detail panel on the right, side by side from 900 px with no page-level
  sideways scroll. The panel's fields sit in open `Card`s (`Section` in the frame), each label
  above its field, and each card's strip is tinted by kind of information. No closed groups and
  no one-line summaries. The panel
  body is the one scroll; its header and the save bar at its foot stay. The save bar there wraps
  onto a second line when the panel is narrow. A card never clips its content, so a row's menu
  opens past the card's edge. History opens from the ⋯ menu. (test: `src/components/admin/work-editor/work-editor.test.tsx`,
  `tests/e2e/admin-record-shell.spec.ts`)
- A show is the same `RecordShell` (HSA-533). The list card holds the setlist under the "About
  this show" row; the panel shows "About this show" as seven cards (HSA-628 adds "Tapes we're looking for"), or the selected row's segment
  panel. A setlist row is one line, at most 48 px: the title's `minmax(0,1fr)` cell gives way
  first and ends in "…". ↑ ↓ and the ⋯ menu show on the selected row only. The segue switch at
  each row's end sets "runs into the next segment" without selecting the row. History is a
  drawer over the panel. (test: `src/components/admin/show-editor/show-editor.test.tsx`)
- The segment panel is four open cards, in this order: "How it was played" (chips that wrap), "Words
  sung" (the largest: one switch per place of the words version, or the ordered list with a note
  that says why), then "Notes" and "Sources" side by side, one column under 560 px. It looks and
  works the same from the setlist and from a song's performances (`?work=`). (test:
  `src/components/admin/show-editor/segment-panel.test.tsx`)
- A song's list card holds "Every performance" under "About this song" (HSA-535). A row is one
  line at 1080 px: the date, the place, "> runs into …", and a square per place of the words
  version. A tap opens the performance's segment panel in the song's panel (`?play=`), in its
  show's draft, with the show's save bar; "‹ Earlier" and "Later ›" step through the song's
  performances. (test: `src/components/admin/work-editor/work-editor.test.tsx`)
- A song's lyric page is the same `RecordShell` (HSA-540), with no layout of its own. Its gold list
  card holds "About this song" (a link to the song's facts), the versions of the words and of the
  tune as rows, the selected words version's passages in the sung order (handle and ↑ ↓), and the
  song's passages. The panel shows the selected version as open cards: its facts (sand), its
  passages' words and its variants (teal), its notes, and "Where it varied". (test:
  `src/components/admin/lyrics-editor/lyrics-editor.test.tsx`)
- A place's list card holds "Shows here" and the places inside it (HSA-537). Its panel opens with
  the Names card: the names in the order they show, each with a drag handle and ↑ ↓, and a note
  that says which name the site shows. A source's list card holds "Facts it supports"; its
  panel's largest card is "Text (private)". (test: `src/components/admin/place-editor/place-editor.test.tsx`,
  `src/components/admin/source-editor/source-editor.test.tsx`)
- An editable list is one entry in `LIST_CONFIGS`. Only the admin path updates or deletes a list
  value. (test: `tests/db/admin-lists.test.ts`)
- One record type's editor never imports another's. (build: folder boundaries)
- A page that a public read never selects from (old-site data, a source's text) stays admin-only.
  (test: the leak test)

## 13. The public read layer

Every public page reads through `src/lib/data/public/`. A record is public when its own flag is
true and the record it sits inside is public too.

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
  count results. A stat reads the counted-show rule. A studio session or an interview is listed,
  marked by type, and counted in no stat. (test: `tests/db/public-show-list.test.ts`)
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
edited. The cutover rules hold. No bulk real data in a migration, seed, test or document.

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
