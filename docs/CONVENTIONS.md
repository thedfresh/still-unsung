# Engineering conventions

How we write code in this repository. Every change follows these rules; a reviewer may send back
a change that breaks one. To change a rule, change this file in its own pull request.

Each rule names its check (principle 4):

- **build**: the type check or a lint rule fails `npm run build`;
- **test**: a named test fails;
- **speed check**: the CI speed check of the realistic archive (*Guardrails* below);
- **review: R<n>**: the independent reviewer checks the named item of the review checklist
  (section 15);
- **unchecked**: no check exists yet. The mark says so plainly.

Sign-in, roles and headers are in section 10. The wider security review (HSA-135) may add more.

The app runs as one process. During a deploy the old and the new process overlap for a few
seconds. No page is cached (section 5), so the two processes never disagree.

## Principles

Five engineering principles (user, 2026-12-01). They come before every rule below. The
foundations work (HSA-267) moves today's code onto them.

1. **One decision, one place.** When two parts of the system (public pages, admin, MCP, import)
   would make the same decision about the data (what counts, what is public, what a record is
   called, what order things go in, how a value reads), it is one function or one database view
   that everyone calls. Stored facts are only read.
2. **Shared before second use.** A decision gets its shared home before a second part needs it.
   Extracting it is part of the second ticket, never a follow-up.
3. **Shared code lives where it can be found:** in a folder named for its job, never in the file
   of its first user. One record type's folder never imports from another type's folder.
4. **Every rule names its check:** a test, a lint rule, the CI speed check, or a named item on
   the independent PR review (section 15). A bare "(review)" is not allowed. Mark a rule with no
   check as unchecked. Tests and lint stay fast. The speed check runs on a generated archive,
   never on real data.
5. **The documents describe what exists.** This file lists only built, checked modules and
   rules. Planned work lives in Jira.

### Guardrails

These checks enforce the principles. Each exception list holds today's files only, and each
entry has a one-line reason. A ticket that moves the code deletes its entries. Never add an
entry; move the code instead.

- **Copy detector.** `scripts/guardrails/copies.mjs` runs jscpd (pinned) in `npm run build`: on
  `src/` and `scripts/` at 35 tokens and 4 lines, and on the tests at 70 tokens and 8 lines.
  A clone that is not in its baseline (`copies-baseline-code.json`, `copies-baseline-tests.json`)
  fails the build. After you remove copies, run `node scripts/guardrails/copies.mjs --prune` and
  commit the smaller baseline; `--prune` never adds a clone. (build; test:
  `scripts/guardrails/copies.test.ts`)
- **Lint by syntax tree** (`scripts/guardrails/lint-rules.mjs`; folders and exceptions in
  `lint-config.mjs` and `lint-exceptions.mjs`). Applies to `src/`, not to tests. (build; test:
  `scripts/guardrails/lint-rules.test.ts`)
  - *Folder boundaries:* a file of one record type (`src/components/ui/<type>/`,
    `src/lib/data/public/<type>*.ts`) never imports a file of another type.
  - *Rule identifiers:* `isPublic`, `includeInStats`, the show-status and extent values, a
    comparison, range or sort on `dateYear`, `dateMonth` or `dateDay`, and a name sort
    (`localeCompare`, a Prisma sort on `name`, `title` or `displayName`) appear only in the owner
    folder of that rule (visibility, counting, wording or order). A check that a date part is
    known (`dateYear === null`) is not an order and is allowed everywhere.
  - *Raw SQL:* `$queryRaw`, `$executeRaw` (and their `Unsafe` forms), `Prisma.sql`,
    `Prisma.raw` and `Prisma.join` only in the foundation folders under `src/lib/data/`.
  (The raw SQL owner folders are `counting`, `visibility`, `order` and `search` under `src/lib/data/`. One file is also an owner: `src/lib/data/shows/edit-history.ts`, whose one query reads the show's change items by parent ID in a fixed query length.)
- **Agreement test** (`tests/db/agreement.test.ts`, fixture `tests/support/agreement-seed.ts`).
  One seeded database with the hard cases. Each foundation adds the assertion that every
  surface (song page, show list filter, show page, admin) gives the same answer. It needs a
  database, so it is slower than lint and the unit tests. (test)
- **Realistic archive, leak test and speed check** (`tests/db/realistic-archive.test.ts`; the
  generated archive is `tests/support/archive-plan.ts` and `realistic-seed.ts`, the page loads
  are `page-loads.ts`, the timing is `speed-check.ts`). The test seeds 850 shows, about 10,000
  segments, 450 works and 250 people once per run, with private records at every level, then runs
  `ANALYZE`. *Leak test:* every public page data load, and a spread of records, must show no
  private record (each carries the text `zzleak`) and no field marked `PRIVATE`. *The CI speed
  check:*
  it prints the median of 5 runs for each page against the budgets (5 ms a record query, 15 ms a
  whole-archive pass, 40 ms and 15 queries a page). It reports only; set `ENFORCE_SPEED_BUDGETS`
  in `speed-check.ts` to make an over-budget page fail. *Song numbers:* on every show, the
  numbered rows are exactly the counted plays of `countedIn`. A new public page adds its load to
  `page-loads.ts`. `npm test` runs it, so CI does. (test)
- **One render per request** (`tests/db/render-once.test.ts`; the server and its query relay are
  `tests/support/page-server.ts`). The test serves the production build on the generated archive.
  A relay in front of the database records the SQL of each query. One request to the largest song
  page and show page must run each query of the record read as often as the read runs it alone.
  Keep `partialPrefetching` off in `next.config.ts`: on, it renders every page twice per request.
  The test needs a build: run `npm run build` before `npm test`. (test)
- **Shared-modules line.** Every pull request description has a line that starts
  `Shared modules used or created:` and names them, or says "none". The agent's
  `scripts/open-pr.mjs` refuses a description without it. (test: `scripts/pr-body.test.ts`)
- **Catalogue test.** `scripts/guardrails/catalogue.test.ts` reads the table below. It fails
  when a path in it does not exist, and when a folder under `src/lib/data/` has no row. (test)
- **Review checklist** (section 15). The independent reviewer reads it before each merge and
  names an item in each finding. (unchecked: the review step runs outside this repository)

## Catalogue of shared modules

One row per decision about the data: the one module that makes it, and the check that keeps it
there. Add the row in the ticket that builds the module.

| Decision | Module | Check |
|---|---|---|
| Visibility: is this record public, through its parent too? | The table `src/lib/data/visibility/rules.ts`, read by `src/lib/data/visibility/where.ts` (`visibleWhere`, Prisma; `hiddenWhere`, its opposite, the admin show list's "not public" filter, HSA-404) and `src/lib/data/visibility/sql.ts` (`visibleSql`, raw SQL) | Lint (rule identifiers: `isPublic` only in the visibility folders and the listed admin files); `tests/db/visibility.test.ts`; `tests/db/agreement.test.ts` |
| Privacy: which fields are never public, and which the agent never sets | The schema's `PRIVATE` and `AGENT-READ-ONLY` marks, copied into `src/lib/content-model.json` and read by `src/lib/visibility/private-fields.ts` | `src/lib/visibility/private-fields.test.ts` |
| Show order: which show comes first (lists, previous and next, first and last, gaps) | `src/lib/data/order/show-order.ts` (`compareShows` for rows in memory, `orderedShowIds` for a Prisma read, `dateAndTimeKey` for shows that tie on date and time; `showOrderSql` in `sql.ts` for raw SQL) and `src/lib/data/order/show-index.ts` (`showIndex`: every visible show in order, with its place, previous and next; a raw query returns its shows and the index sorts them) and `src/lib/data/order/show-neighbours.ts` (`showNeighbours`: the shows just before and after one show among the shows a `where` keeps, on `orderedShowIds`; the show editor walks every show, private ones too) | Lint (rule identifiers: a comparison, range or sort on `dateYear`, `dateMonth` or `dateDay` only in the order folders); `tests/db/show-order.test.ts` (the comparator, the SQL form, the index and the neighbours agree); `tests/db/agreement.test.ts` |
| Partial-date range: does a date lie inside a range (a period, a year page, a membership); is a record's own range a range (its end starts after the whole start) | `src/lib/order/date-range.ts` (`liesWithin`, `mayOverlap`, `endFollowsStart`); in raw SQL `withinDatesSql` (`src/lib/data/order/sql.ts`). Save rule 25 and the show editor's date box (`parseDateText`) call `endFollowsStart` | `src/lib/order/date-range.test.ts`; `tests/db/show-order.test.ts` (the SQL form agrees); `tests/db/save-rules.test.ts` → "rule 25" |
| Equal values: do two values hold the same data, whatever order built their keys | `src/lib/same-value.ts` (`canonical`, `same`: key-sorted JSON text; an undefined value reads as null), called by `undoItems` (`src/lib/data/changes/undo-items.ts`), `trialOf` (`pending.ts`) and `copyProposal` (`src/lib/shows/draft-proposal.ts`) | `src/lib/same-value.test.ts`; `tests/db/undo.test.ts`; the copy detector |
| Counting: what counts as a play, a show, a gap, a debut; every count by name | The rules as Prisma `where` builders in `src/lib/data/counting/where.ts`, each cut into show-, set- and segment-level pieces (`countedShowWhere`; `countedPlayWhere` bottom-up and `showWithCountedPlayWhere` top-down from the same pieces; `heardWhere`, `playedOrHeardWhere`, `quotedWhere`), and every count on them in `src/lib/data/counting/` (`playIndex`, `workPlays`, `showStats` (the gap, debut, mark and comeback flag of each counted song of one show, for the Details view and the Show view's Stats section, on the same read as `workPlays`; a comeback is a gap of `BUSTOUT_GAP` = 50 shows or more, `isBustout` in `src/lib/counting/play-marks.ts`), `workSummary`, `allWorkSummaries`, `countedIn` and the show, place, band and person counts (`ShowRule`: `counted` for the public pages, `every` show for the admin; `placeCounts`, `showsByBand`, `allWorkSummaries` and `personShowCounts` take it, and the admin catalogue's rows ask for `every` on every kind, HSA-435; `workShowCount` and `personShowCount`: one record's shows under `every`, for the pill in the record frame's header, HSA-437); `showThatWasNotWhere` and `showsThatWereNot`: the canceled, spurious and Hunter-absent shows, item 149); `src/lib/counting/` holds the delivery rule and `markPlays` (the gap, debut, last play and first heard from the show order; no database), with `playMark`: a play is "only" (the one play: never "first" or "final"), "first", "final" or none (HSA-378), and `longestGap`: the largest gap of a counted play and the show that ends it, which `workSummary` carries; `workPlaysAndSummary` gives a work's plays and summary from one read, for the song page (HSA-386). Hunter's key: `src/lib/people/hunter.ts` | Lint (rule identifiers: `includeInStats`, the show-status and extent values only in the counting folders and the listed files); `tests/db/counting.test.ts`; `tests/db/agreement.test.ts` |
| Place tree: the chain above a place, every place inside it, the counts rolled up (HSA-185) | The pure walks in `src/lib/places/tree.ts` (`treeOf`, `chainOf`: the places above, nearest first, stopping at a loop; `insideOf`: a place and every place inside it; `rollUp`: each place's direct and total counts; no database, relative imports, so save rule 19 and the Node import call them). The one read in `src/lib/data/places/` (`tree`: every place in one query, with its kind, slug, public flag, latest public name and latest name, kept for the request with React `cache`; `publicChain`, `publicPlacesInside`, `townAndRegion`; `placeCounts(db, rule)`: the counting module's `showsAttachedToPlaces` rolled up the tree, so the admin (`every`) and the public pages (`counted`) differ only by the counting rule). No recursive SQL. The place line, the place pages and list, the show lists' place filters, the admin place list, detail and editor all read it. `showPlaceFacts` (addresses) keeps its own step-by-step walk: the save reads each step in its own transaction | `src/lib/places/tree.test.ts`; `tests/db/agreement.test.ts`; `tests/db/public-places.test.ts`; `tests/db/save-rules.test.ts` (rule 19) |
| Name use: which shows use a name of a place, and when (HSA-245) | `src/lib/places/name-use.ts` (`nameUse`, pure: a show with no name of its own counts under the latest name; the count, the first and last show and year of each name) and `src/lib/data/places/name-use.ts` (`placeNameUse`: every show at the place; `showsOfNameWhere`: the list filter for one name). The public place page, the place editor, the shows list and the save's refusal to remove a name (`placeNameInUseRefusal`) read it. Words: `nameYearsText`, `nameInUseWords`, `latestNameChangeWords` in `src/lib/data/wording/places.ts` | `src/lib/places/name-use.test.ts`; `tests/db/place-source-editors.test.ts` |
| Date validity: a stored date can be (a real calendar day, a month only with a year, a day only with a month, a year from 1 to 9999) and a show's order on the date is from 1 (HSA-344) | `src/lib/dates/validity.ts` (`partialDateProblem`, `dateSpanProblem`, `orderOnDateProblem`, `partWords`; pure, no imports, so the save rules run it under Node). The editors' date boxes (`parsePartialDate`, so `parseDateText` too) and the show editor's order box call it; save rule 26 (`dateValidity` in `src/lib/data/rules/record-rules.ts`) calls it for every type in `DATE_RANGE_TYPES`, so the admin and the MCP tools get the same answer | `src/lib/dates/validity.test.ts`; `src/lib/partial-date.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "rule 26" |
| What the save tidies on every path (HSA-344): trimmed text, and a talk segment with no extent or portion note | `src/lib/records/stored-text.ts` (`isTrimmedText`: a record's name, display name or title, a note's text, a segment's portion note and summary (HSA-348), a vocal entry's scope note (HSA-353), the page a version's words are taken from (HSA-366) and a rendition's description (HSA-367); the edit checks in `src/lib/validation/content.ts` trim them, and a blank that may be empty is none). `src/lib/counting/talk.ts` (`isTalkSegment`: spoken with no work; `TALK_VALUES`: complete, no portion note), which the show editor's `segmentValues` and the save's `clearTalkParts` (`src/lib/data/changes/talk-parts.ts`, called by `writeEdits`, never by an undo; its `talkNotes` puts a note in the preview when the save drops an extent or portion note that an edit sent, HSA-348) both read | `tests/db/editor-mcp-sync.test.ts` |
| Name sort: a leading article and punctuation ignored | `src/lib/order/names.ts` (`compareNames`, `sortByName`; `compareNamedRecords`: the admin record lists' order, by name then by ID, and `nameNeighbours`: the records before and after one in that order, the song editor's previous and next links, HSA-404); in raw SQL the function `sort_name` through `nameSortSql` (`src/lib/data/order/sql.ts`) | Lint (rule identifiers: `localeCompare` and a Prisma sort on `name`, `title` or `displayName` only in the order folders); `src/lib/order/names.test.ts`; `tests/db/show-order.test.ts` (the SQL form agrees) |
| Work on a source: the columns of one `SourceWork` row, whichever editor writes it (HSA-409) | `src/lib/sources/source-work-values.ts` (`sourceWorkColumns`, pure: source, work, version and place; the order in the source only when the caller sets it). The source editor's Contents (`buildSourceEdits`) and the work editor's "Appears on" (`buildWorkEdits`) both call it. The song side lists the rows by the source's date, then its title, in `getWorkEditData` | `src/lib/works/work-edits.test.ts` → "adds, changes and removes a row on a source"; `tests/db/work-editor.test.ts` → "Appears on"; `tests/e2e/admin-work-editor.spec.ts` |
| Band group: which of the six groups a band is in | `src/lib/band-group.ts` (`bandGroup`: Robert Hunter, Roadhog, Comfort and Dinosaurs by band; any other Hunter band is Ad Hoc; a band that is not Hunter's is Guest Appearances; `groupsOfBands`: a show with no band is Ad Hoc; `BAND_GROUP_LABELS` and `parseBandGroup` for the chips and the address). The colour theme (`src/lib/band-theme.ts`) and the show list's band filter both read it. The show's own public band for a row is `showBandTheme` (`band-theme.ts`: slug and flag, or null for a private band); the song, person and card reads all call it. A grid row's band mark is `bandStripeClass` in `band-theme.ts` (the theme and a 4 px left stroke, `.band-stripe` in `globals.css`); `DataTable` draws it from a row's `band`, and every grid passes the show's own band, never a set's (HSA-420); the admin lists reuse the helper | `src/lib/band-group.test.ts`; `src/components/ui/shared-parts.test.tsx`; `src/lib/band-theme.test.ts`; `tests/db/public-show-list.test.ts` |
| Setlist: a show's segments as flat rows, the runs of joined rows, the song numbers, the compact setlist, the improvised pieces | `src/lib/data/setlist/` (`forShow` and `flatRows` for the rows, on `visibleWhere` and the counting module's `countedIn`; `runs`; `numberSongs` and `countSongs` in `numbers.ts`, from the counting marks; `compactSetlist` in `compact.ts`, once per run; `improvisedPieces`). The words of the rows are in `src/lib/shows/` (`setlist.ts`, `details.ts`). The Compact view's Performance notes are `buildPerformanceNotes` in `src/lib/shows/performance-notes.ts` (pure: one entry per person who sang, from the same rows and the show's lineup, never a second read; HSA-382). Who played is `whoPlayed` in `src/lib/shows/who-played.ts` (pure: the show's lineup, members first, then every guest of the show, a set or a song with where they played; HSA-418) | `tests/db/setlist.test.ts`; `src/lib/data/setlist/runs.test.ts`, `numbers.test.ts`, `compact.test.ts`; `src/lib/shows/performance-notes.test.ts`, `who-played.test.ts`; `tests/db/public-show.test.ts`; `tests/db/realistic-archive.test.ts` (the numbers equal `countedIn` on every show); `tests/db/constraints.test.ts` (the database refuses a nested segment); the speed report |
| Show list: which shows a list holds, from which filters, in which order | `src/lib/data/shows/public-list.ts` (`filterShows`, on the show index, whose `hasPage` flag says a show has a page; the counting module's `countedShowIds` and `setBandPairs`, `showsWithPlays` and `loadLineupFacts`; the text filters are in `public-list-find.ts`; the place filter is `publicPlacesInside` of the place module; a date test is `liesWithin` and `fallsOnDay` in `src/lib/order/date-range.ts`) | `tests/db/public-show-list.test.ts`; `tests/db/agreement.test.ts` |
| Show time: a label's default time, and the order a date needs where shows tie on time (save rule 5) | `src/lib/data/shows/show-times.ts` (`defaultMinutes`; `orderTies`, pure; `findOrderTies`, called by rule 5 of the save-rules module and by the legacy import; `newShowOrders`, pure, and `ordersForNewShow`: a new show with no time on a full date takes the next order, and a show it ties with that has none takes the first free number, HSA-347). Runs under Node too, for the import | `tests/db/show-times.test.ts`; `scripts/import-legacy/rules.test.ts`; `src/lib/shows/new-show.test.ts`; `tests/db/new-show.test.ts` |
| Show delete: what a show's delete takes, in words, and the line after it (HSA-393) | `src/lib/data/shows/delete-show.ts` (`showDeletePlan`: what goes by kind and count, from `collectParts` of the compound-actions module, in the words of a set's delete, `describeAttached` in `src/lib/shows/draft-moves.ts` (one table of the words of each kind: sets, rows, bill rows, recordings, passages covered, renditions, motifs heard, variant ticks, vocal and lineup entries, citations, mentions, outside IDs, notes); a show counts each note that goes once; and rule 36's refusal; `deleteShow`: one `delete Show` with `withParts` through `saveAdminChanges`; `deletedShowLine`: the show list's line, read from the change). The name is `showOfWords` of the labels module. The panel is `ShowDelete` (`src/components/admin/show-editor/show-delete.tsx`), from the Show ⋯ menu | `tests/db/show-delete.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "a show's delete from the editor and an agent's delete Show with parts take the same records, and are refused in the same words (HSA-393)"; `tests/e2e/admin-show-delete.spec.ts` |
| Record delete: what the delete of a work, person, band, place or source takes, what blocks it, in words with links, and the line after it (HSA-402) | `src/lib/data/compound/record-uses.ts` (`DELETE_WITH_PARTS_TYPES`; `recordUses`: every record outside the delete that points at the record or at one of its parts, found from `referrersOf`, by link and target, each named by where it is with `describeTarget` and linked to its admin page; a mention on another record that names it or a part blocks, as rule 36 does for a show; a record the same call deletes does not block, nor does a mention made on it, and a record it updates blocks no more only if the update moves the pointer off the record; a saved change that names the record as its evidence blocks, and the words say to merge it instead; `placeOf` says where each kind of blocking row is, and `src/lib/data/compound/record-uses.test.ts` fails when a link that can block has no words or no place; `recordBlocks` and `recordInUseRefusal`: Robert Hunter first (`HUNTER_DELETE_WORDS` of `src/lib/people/hunter.ts`, which `writeEdits` also refuses on a plain delete, on every path), then the uses, read once); `src/lib/data/compound/record-losses.ts` (`recordLosses`: what the delete changes on other records without blocking, named with their links: the other end of a suite, source or basis link, and the notes and pages whose wikilinks point at the record); `expandEdits` runs it on every such delete with parts, so the admin and the MCP `delete_with_parts` refuse in the same words); `src/lib/data/records/delete-record.ts` (`recordDeletePlan`: what goes by kind and count from `collectParts`, the blocking groups and the losses; `deleteRecord`: one `delete` with `withParts` through `saveAndApply`, which also discards the editor's kept draft; `deletedRecordLine`: the record list's line, read from the change); the words in `src/lib/data/wording/record-delete.ts` (`recordGoesWords`, one phrase for each kind of part; `blockHead`, one phrase for each link that blocks, "12 rows play it"; `recordInUseWords`, `blockAdvice`, `linkLossTail`, `wikilinkLossWords`; `deletedRecordWords`; the review's and the users page's own copy). The control is `RecordDelete` (`src/components/admin/record-editor/record-delete.tsx`): a trash icon "Delete this work…" on every record editor's page, the review in the shared `Modal`. Shared with the show's delete: the review read again just before the save, `useCheckedDelete` (`src/components/admin/use-checked-delete.ts`); the list's line with its Undo, `DeletedLine` (`src/components/admin/deleted-line.tsx`); the count phrases, `countsByKind` and `ATTACHMENT_PHRASES` of the words module, which `describeAttached` also reads. The users page's remove asks first (`UserRemove`, `src/components/admin/user-remove.tsx`) | `src/lib/data/wording/record-delete.test.ts`; `src/lib/data/compound/record-uses.test.ts`; `tests/db/record-delete.test.ts` (each kind: every dependent goes, one Undo brings it back, the agent's delete with parts makes the same changes); `tests/db/record-delete-blocks.test.ts` (every blocker of each kind is named with a link, a mention reads "mention on work …"; the same-call cases); `tests/e2e/admin-record-delete.spec.ts` |
| Record merge: what the merge of a work, person, band, place or source into another of its kind moves, what goes because the kept record has the same, which names the kept record takes, which addresses send readers on, why a merge is refused, and the line after it (HSA-403) | `src/lib/data/records/merge-record.ts` (`recordMergePlan`: a trial of `mergeEdits` and `repointDetailRows` in a transaction that is rolled back, so the review lists what the save moves and refuses in the save's words; `mergeRecord`: one `delete` with `mergeInto` through `saveAndApply`, which also discards the kept draft of the record that goes; `mergedRecordLine`: the kept record's line, read from the change through `editorChangeRoot` of `delete-record.ts`, which the delete's list line also reads); `src/lib/compound/merge-names.ts` (pure: `mergedNames`, the name and other names of the record that goes become other names of a work, person or source that stays, once each, folded by `foldName`, a shown name stays shown; `mergeEdits` writes them in the same change; `addedNames` for the review); `src/lib/data/compound/merge-twins.ts` (what is a twin and what is a self-link: an identical credit, lineup entry, usual singer, link between a source and a work, citation or suite link, and a motif passage with the same key, stays as the survivor's row, and what hangs from the loser's copy moves to it; a link that would join the survivor to itself goes; `mergeEdits` and `repointDetailRows` both read `droppedRows`); a suite's links take the positions after the survivor's own; the saved changes that name the record that goes as their evidence name the record that stays, as items of the same change (`repointDetailRows`), so one Undo points them back; the review is the save's own `writeEdits` in a transaction that is rolled back, so a clash on a unique value is a refusal in words; the words in `src/lib/data/wording/record-merge.ts` (`MOVE_PHRASES`, one phrase for each model that can move, sharing `LINK_PHRASES` and `ATTACHMENT_PHRASES` with the delete's words; `evidenceWords`, `selfLinkWord`, `UNIQUE_CLASH_WORDS`; the review's copy). The control is `RecordMerge` (`src/components/admin/record-editor/record-merge.tsx`): "Merge into another work…" on every record editor's page (a work's and a person's open it from the record frame's ⋯ menu, `RecordFrame` in `record-frame.tsx`, HSA-437; the other kinds keep their button until their frame ticket), the shared `RecordPicker` and the review in the shared `Modal`, saved through `useCheckedDelete`. The review's foot, `ReviewButtons` (`src/components/admin/review-buttons.tsx`), is shared with `RecordDelete`; the line, `MergedLine` (`src/components/admin/merged-line.tsx`), is `ChangeLine` of `deleted-line.tsx`, as the delete's line is. The actions share their input (`src/app/admin/(frame)/[kind]/editor-record-input.ts`). The MCP tools have no merge (`expandEdits`) | `src/lib/compound/merge-names.test.ts`; `src/lib/data/wording/record-merge.test.ts` (every model that can move has words); `tests/db/record-merge.test.ts` (each kind: the review, everything moves in one change, the old address redirects, one Undo puts both back; what goes as a twin, for a credit, a usual singer, a lineup entry, a source link, a citation and a motif passage; a suite's links renumber; a self-link goes; a clash on a unique value is a refusal; the evidence moves and one Undo points it back; each refusal; the agent's merge refused); `tests/e2e/admin-record-merge.spec.ts` |
| New show: the least a show needs, made from the admin show list (HSA-347) | `src/lib/shows/new-show.ts` (pure: `readNewShow`, a date with at least a year and a place or a band; `newShowEdits`, the edits of the shared save: a new place or band (`newRecordEdits`), the `create Show` with the usual show type and the order from `ordersForNewShow`, and the orders of the shows it ties with) and `src/lib/data/shows/new-show.ts` (`createShow`: the usual show type is `isUsualShowType` of the wording module, the save is `saveAdminChanges`). The public mark is the default of a new record, `NEW_RECORD_PANEL_FIELDS` of the visibility module. The form is `NewShowForm` (`src/components/admin/show-editor/new-show-form.tsx`), on the show editor's `DateFields` and the `RecordPicker`, in the frame every "New …" form shares (`NewRecordFrame`, *New record from a list page* row) | `src/lib/shows/new-show.test.ts`; `tests/db/new-show.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "a new show from the admin show list and an agent's create Show give the same record"; `tests/e2e/admin-show-new.spec.ts` |
| New record from a list page: the least a song, a person, a band, a place or a source needs, made before any show uses it (HSA-401) | `src/lib/records/new-record.ts` (pure: `readNewName`, the name or title as `typedName` keeps it; `newListRecordEdits`, the edits the other editors already send: `newPersonEdit` for a person, `newRecordEdits` for a place or a band, a `create Work` with the title and the usual work kind, a `create Source` with the title; no key and no public mark, so the save makes the key and the record takes the default of a new record, `NEW_RECORD_PANEL_FIELDS`) and `src/lib/data/records/new-record.ts` (`createListRecord`: the usual work kind is `usualWorkKindId` of the wording module, which the show editor's new work in a row takes too; the save is `saveAdminChanges`). The form is `NewRecordForm` (`src/components/admin/new-record-form.tsx`) in `NewRecordFrame` (`src/components/admin/new-record-frame.tsx`: the "+ New …" button, the evidence, the save's problems, Save and Cancel), on the catalogue list page of each kind | `src/lib/records/new-record.test.ts`; `src/lib/data/wording/songs.test.ts` → "the kind a new work takes"; `src/lib/data/addresses/slugs.test.ts` → "the key of a new person"; `tests/db/new-record.test.ts` (each kind, its key and its Undo, and "makes the same record as an agent's create with the same edits"); `tests/e2e/admin-record-new.spec.ts` |
| What waits for the admin: how many previews are open and how many drafts the admin keeps (the rail badge; the admin home, HSA-453, reads the same function) | `src/lib/data/admin-counts/index.ts` (`adminCounts`: one query for `countOpenPreviews`, which uses the one `openPreviewWhere` of `src/lib/data/changes/pending.ts`, and one for `countKeptDrafts` of `src/lib/data/drafts/index.ts`; rule breaks are not counted) | `tests/db/admin-counts.test.ts` |
| Same event: the other shows with a show's event name, in its year and in other years (item 147; there is no show group or event record) | `src/lib/data/shows/same-event.ts` (`sameEvent`, from the show index, which carries `eventName`; no query of its own; the year test is `liesWithin` of `src/lib/order/date-range.ts`). The event's words are `eventLabel` of the labels module | `tests/db/same-event.test.ts` |
| Address: the path of a record, what a public path answers (record, one 301, 410, date range, not found), the slug of a record, and the old path kept when a slug changes | `src/lib/data/addresses/` (`pathFor` and `urlFor` in `paths.ts`, no database; `resolve` in `resolve.ts`, on `visibleWhere` and the `Address` table; `slugFor` in `slugs.ts`, the one slug rule, no database, used by the save and by the legacy import's `step-slugs.ts`; `followSlug` in `follow.ts`, which `writeEdits` calls when a show's date or label or a record's name changes, and `place-slugs.ts` for a place's names; `keepOldPath` in `keep-old.ts`, in the same transaction as a slug change). `parseEdits` refuses a typed slug. `pathFor` builds only the types in `BUILT_KINDS` (the one list of built pages); any other type, such as a source, gets null and renders as plain text. `addressOf` builds the address of any type with a family, for old paths and redirects only. `publicHref` in `src/lib/record-links.ts` is `pathFor` under its old name. The proxy (`src/proxy.ts`) answers every record page, old address and placeholder through `resolve`: also the old numeric show address (after the year, so a year stays a year), the bare old indexes (one 301 to the lists), the old beta page (301 home) and design page (410), and a 410 with the removed page as its body. The about and credits guide pages have fixed paths at the root (`ROOT_GUIDE_SLUGS`) | `src/lib/data/addresses/paths.test.ts`, `slugs.test.ts`; `tests/db/addresses.test.ts`, `tests/db/slugs.test.ts`; `tests/db/import-legacy.test.ts` |
| Wording: how a stored value reads (dates, certainty, delivery, extent, cut marks, counts, summaries, citations, passages) | `src/lib/data/wording/` (`record-frame.ts`: the pills of the admin record frame's header, `publicPillWords`, `playedAtWords`, `appearedAtWords`, `billedAtWords`, HSA-437; `dates.ts`: `dateWords`, `publicDate`, `isoDateText`, `dateInWords`, `shortDate`, `certaintyWords` and `certaintyNote` (every value: the admin, the editors' chips and the Changes page read these, so they keep "probable"), `publicCertaintyWords` and `publicCertaintyNote` (the public form, which every public page reads: CONFIRMED and PROBABLE say nothing, POSSIBLE says "possible", UNKNOWN says "not known", HSA-411; `doubtRank` of `show-page.ts` ranks doubt the same way), `partialDateNote` ("date not known exactly"), `storedDateText`, a stored `@db.Date` value as `YYYY-MM-DD`; `times.ts`: `timeText`, the confirmed time or the label, `clockText`, the stored time in the show editor's box (`20:30`, `24:00`), and `storedTimeText`, a stored `@db.Time` value or its ISO string as `clockText` words it; `shows.ts` (with `showBillText` and `countSentence` for a year list's card, `isUsualShowType`: the usual show type, a public performance, which `showTypeNote` leaves unsaid and a new show takes, HSA-347, and `songCountCell`, a show's count in a table cell, P13), `review.ts` (with `cardStatusWords`, a card's status line, P13, and `SHOW_STATUS_OPTIONS`, the show statuses as a choice list, which the show editor's status field and the admin show list's status filter read, HSA-404), `citations.ts` (with `factOfRecord`, one fact of a named record as a cite label reads it, "the band of set 1", HSA-364), `passages.ts` (with `versionOfWords` and `wordsFromWords`: what a version is of, and where its words are taken from, HSA-369; `roleWords`, `PASSAGE_ROLE_OPTIONS`, `relabelWords` ("verse 7 to verse 12 become verse 6 to verse 11"), `passageRecordName`, `passageInUseHead` (rule 32's refusal and the lyric page's greyed-out delete) and `passageInUseWords`, HSA-370; `PASSAGE_CHANGE_OPTIONS` ("Changed", "Added", "Left out"), `variantMoveLockWords` (why a variant's version is locked: "1 row uses it") and `variantMoveRefusal` (rule 29's refusal, on the same count of rows, HSA-374), `variantRecordName` and `variantInUseHead` (rule 35's refusal and the lyric page's greyed-out variant delete), HSA-371; `renditionCountWords` ("1 rendition", a setlist row's chip) and `whichTimeWords` ("2nd time", which time of a passage a rendition names), HSA-372), `songs.ts` (also, HSA-442, the "documented" wording of plays: `setlistsText`, `playsText`, `SONG_LIST_WORDS`, with `FIRST_LABEL`, `ONLY_LABEL`, `FINAL_LABEL` and `SETLIST_COUNT_NOTE` of `show-page.ts`: a count of plays is a count of documented setlists, said once per page; `isUsualWorkKind` and `usualWorkKindId`, the kind a new work takes, HSA-401; the song page's tile labels `SONG_FACT_LABELS`, table headings `PERFORMANCE_COLUMNS`, a row's notes `performanceNotes` from `playMarkText`, and `lyricsLinkText`, HSA-386), `places.ts`, `people.ts` (also the person page's tile labels `PERSON_FACT_LABELS`, table headings `PERSON_SHOW_COLUMNS`, a row's part `appearanceRoleText` on `performerRole`, `instrumentsText`, `bandsText`, `personRolesText`, `PERSON_SHOWS_TITLE` and `personShowsIntro`, HSA-388); `lists.ts`: `matchCountText`, `membershipText`, `showSpanText`, `yearShowsText` and `yearBarsText` (the homepage's year bars: a year link's name and the line under the bars); `yearSpanText` ("1977–1980"), the place and band pages' tile labels `RECORD_FACT_LABELS` and the place page's table headings `PLACE_SHOW_COLUMNS` (P13); `evidence.ts`: `evidenceWords`, a change's evidence and a citation's support in the admin (`describeChangeEvidence` is its old name), with `evidenceRefusalWords` (the save's refusal of a delete of evidence) and `recordingInUseWords` (why a recording is not deleted: its citations, or the changes it is the evidence of; HSA-360) and `showInUseWords` (rule 36's refusal of a show's delete; HSA-393); `rendition-variant.ts`: how a rendition made a variant reads, HSA-374; `promote.ts`: `promotionPlanWords`, the plan of a promotion of variants into a version, `promotionRefusal`, its refusals (named with `passageRecordName` and `variantRecordName`), with `rowsMoveWords` ("n rows will move to it") and `rowsTickSomeWords` ("n rows tick only some"), HSA-375; `standardWords` (what a promotion does to the standard version, in the plan and the page's review), `PROMOTE_WORDS` (the lyric page's promote steps: the tick bar, the marks "changed by the variant …" and "edited", "Move it" and "Leave it on …") `onSaveWords` (the review's "On save" lines), `promoteCountWords` (the plurals of the steps) and `suggestedRecordingWords`, HSA-376; `authors.ts`: `authorWords`, who made a change ("you", "an agent", "the import", another admin's email), and `AUTHOR_FILTER_LABELS`, HSA-357; `show-page.ts`: the Show view's section titles, the Stats labels and the stage-talk lead `talkLead`; the Compact setlist's talk mark, "fragment of" and `sungByText`, and the Performance notes' labels and lines, HSA-382; the Compact view's card words: the Statistics labels and footnote, the empty lines, `recordingTypeName`, `performerRole` (one wording of a person's part, also "absent"), `guestLine` and `guestLineParts` (one wording of a guest wherever the page names one: "with Jane Doe on guitar, in Set 2", "possibly with …", HSA-418), `contributorCredit` and `quotedWords`, HSA-383; the segment table's column labels `SEGMENT_COLUMNS`, HSA-384). Each phrasing is written once. Pure: no database | `src/lib/data/wording/shows.test.ts`, `songs.test.ts`, `passages.test.ts`, `times.test.ts`; lint (rule identifiers: the show-status and extent values only here and in the counting folders and the listed files) |
| Labels: what a record is called, the name a show used for its place, the place line with its chain, the show title, the record card | `src/lib/data/labels/` (`placeNameUsed`; `placeLine` with `placeChain` in `place-chain.ts`; `placeLinesFor` in the same file, the place line of every show in a list from one read of the place tree, and `showLabelsFor`, the labels of a list with their place lines: every show line with a town uses them, never a query per show; `showLabelOf`; `showTitle`, `showDateLine`, `eventLabel`; `setLabelOf` (a set's name from its set type) and `bandOfSet` (the band a set was played by: its own public band, else the show's), in `set-label.ts`, which the show page, the show list and the song page's table call (HSA-386); `showOfWords`, a show in an admin sentence ("the show of 1980-11-14, Test Band, Test Radio"), for its delete (HSA-393); `adminShowName`, a show's name in the admin ("Show 1980-11-14, Test Radio"), for the show editor, its previous and next links, the read-only facts and the Changes page; `adminShowLine` and `editedShowLine`, the same date and place name for a bar ("1981-03-14 · Test Hall", the lyric page opened from a show row, HSA-373); `recordCard`, which links through `pathFor` of the addresses module; `workTitleWithWriters` and `listTitles` in `work-title.ts`: where a song is picked from a list of matches, a title that another work shares adds the writers' last names or "traditional". Only `matchNames` of the search module and the public song list call them; setlists and record pages keep the plain title; `writerKind` in the same file: who wrote a work, for the song list's filter; `showReference` and `setReference` in `agent-reference.ts`: the reference an agent's tools take for the show and a set, which "Copy reference" in the Show ⋯ and set ⋯ menus copies, HSA-355; `rowLine`, `rowFactsOf` and `rowLinesOf` in `row-line.ts`: a setlist row named in a refusal, "1981-03-14 · Test Band · Test Song" or "1981-03-14 · Test Band · set 1, row 2", in show order on `compareShows`, two queries whatever the number of rows, relative imports so the save rules run it under Node, HSA-367) | `src/lib/data/labels/labels.test.ts` (with "rowLine"); `tests/db/save-rules.test.ts` (rules 28 to 32); `tests/db/public-show.test.ts`; `tests/db/same-title.test.ts`; `tests/db/venue-lines.test.ts`; `tests/e2e/admin-show-cite.spec.ts` |
| Membership: who is in the lineup, who sang | `src/lib/membership/` (pure: `membersOn` in `members.ts`: the band's members on a date, which the public show page's `buildLineup` and the show editor's `readLineups` both call, and `entryRole`: an entry's role as member, guest or absent; `inheritedLineup` (`inherited.ts`: the people a song inherits from the band, the show and the set, which the show editor's `inheritedAt` calls); `lineupState`, `inLineup` and `memberCovers` for the lineup, in which Hunter is a member of every show of his own bands whatever his member dates say; `singersOf` for who sang: the segment's lead entries of the whole row, else the work's default singer when in the lineup, else Hunter; `isWholeRow` decides an entry's scope (no passage, no description), `isSongLead` is the one test for a lead of the whole row (the setlist, the Details view and the show editor all call it), and the show editor's `isWholeRow` calls it; `partSingers` gives the extras: harmony, backing and a lead of one part, which never replace the song's singer, HSA-365; `partWordsOfVocal` in `part-words.ts` words a part-only entry once, "lead on the bridge", for the setlist row and the "sang" list). `src/lib/data/membership/` reads what the rules need (`defaultSingersOf`), gives a show page its derived singers (`singersForSegment`) and a person's "sang" list (`sangAt`, with the shows of each song; `songsSungByShow` puts those songs on each row of the person page's appearances table with no read of its own, HSA-388). `singersOfItem` (`src/lib/shows/singers.ts`, pure) reads those answers on a public setlist row once: the song's singers and whether someone other than Hunter sang, for the title's colour and the Performance notes (HSA-382). `singersByWork` (`work-singers.ts`) gives the song list's "who sang it" filter (default singers and vocal entries). `appearancesOf` (`src/lib/people/appearances.ts`) and the show page's `buildLineup` both call `memberCovers`; `loadLineupFacts` (counting module) reads the lineup entries. `band-checks.ts` (HSA-247, pure, on `memberCovers`): `showsOutsideMembers` (the shows no member's dates reach), `showsTouched` (the shows that get another lineup when the members change) and `isUndated`. The band editor's data module (`src/lib/data/bands/checks.ts`, with `buildStrip` of `src/lib/bands/timeline.ts`) makes each count once; the editor's review reads `showsTouched` | `src/lib/membership/lineup.test.ts`, `members.test.ts`, `inherited.test.ts`, `singers.test.ts`, `band-checks.test.ts`; `src/lib/bands/timeline.test.ts`; `src/lib/shows/singers.test.ts`; `src/lib/people/appearances.test.ts`; `tests/db/membership.test.ts` |
| Text: Markdown and wikilinks on public pages. A link to a public record goes to its address today; a private, missing or unknown target is plain words | `src/lib/data/text/` (`renderText` and `resolveLinks` in `render.ts`, on `visibleWhere`, `orderedShowIds` and `pathFor`; `replaceWikilinks` and `wikilinksOf` in `rewrite.ts`, no database; the type names are the one table `PREFIX_KIND` of `src/lib/wikilinks.ts`, which `answerFor` reads by kind, with the save scan and the backlinks; `noteLead` in `lead.ts`, the first line of a note as plain words, cut at about 140 characters, for a card in a list, HSA-385). The component `PublicText` (`src/components/ui/public-text.tsx`) is the one way a public page shows a note or page text; `MarkdownBody` with `links` makes a Markdown link live | `src/lib/data/text/rewrite.test.ts`; `tests/db/text.test.ts` |
| Rename: the wikilinks that name a record by its old name (HSA-433). A rename of a work, source, person, band or place name adds an update for each note, guide page and page text whose link names the old name and resolves to the record. It finds them from the backlinks table, reads the type names from `PREFIX_KIND`, keeps the link text and heading, and leaves a shared-name link that resolves to another record. It leaves the links, with a note in the review, when another record wins the new name or the new name cannot go inside a link; it refuses a call with two renames that swap names. It runs in the shared preview, so the plan, the apply and one Undo hold name and links together; the review lists the count ("3 notes and 1 page link to the new name"), derived from the items so every readout shows it | `src/lib/data/compound/rename-links.ts` (`rewriteRenamedLinks`, called by `previewChanges`); `retargetWikilinks` in `src/lib/data/text/rewrite.ts`; `rescanAfterRename` (same file) runs at the end of `writeEdits`, only for a call that renames or undoes: it scans the written texts and the texts that link records of the old or new name again; `renameNotesOf` in `src/lib/changes/rename-notes.ts` words the count line for `buildReadout` | `tests/db/rename-links.test.ts`; `src/lib/data/text/rewrite.test.ts` |
| Search: which records a typed text finds, by name (other names, match spellings, accents, case) and by date; every public show, marked when it does not count | `src/lib/data/search/` (`matchNames` in `names.ts`, the one name rule, one SQL query, for a `viewer` and a `scope`; `holdsName` in `fold.ts`, the same rule on rows a page holds; `foldSql` is `foldName` of `src/lib/fold-name.ts` in SQL; `parseDate` in `dates.ts`, no database; `suggest` for the header box, one query and none for a date; `find` for the results page; `showResults` in `shows.ts`, public shows by date or by event name (an event is a name on its shows, item 147), with their notice from `uncountedShowFacts` of the counting module and `showNotice` of the wording module). The public show list's text filters, the admin pickers and lists, the setlist's title field and the MCP `search_records` match names through it. A list page's own search box over rows it holds uses `holdsName` | `src/lib/data/search/dates.test.ts`; `tests/db/search.test.ts` (accent, other name, match spelling, each date form, a private record never found, one query for `suggest`); `tests/db/search-records.test.ts`, `tests/db/public-show-list.test.ts`; lint (raw SQL only in the foundation folders, which now include `src/lib/data/search/`) |
| Lists: how a list reads its query, cuts its pages and writes the address of each view; which view is indexed | `src/lib/lists/` (`parseQuery`, `pageParam`, `searchParam`, `pageOnlyParamsSchema` and `listPage` in `query.ts`; `cutPage`, `pageCount`, `pageWithin` and `firstRowNumber` (the number of a page's first row, for an ItemList's positions) in `pages.ts`; `listHref`, `isPlainList` and `pagedHref` in `address.ts`, read through each list's `ListAddress`: `PEOPLE_LIST`, `PLACES_LIST`, `SONGS_LIST` and `SHOWS_LIST`). The components are in `src/components/ui/list/` (`ListView`, `ListRow`, `ListForm`, `SearchField`, `SelectField`, `SortField`, `ListSection` for a long list on a record page, `Pager`, `RecordName`, `CountLink`, `ShowsCount`, `ShowDate`, `ShowDateLink` (a show's ISO date as a title link in a table: the song page's and place page's tables) with `showDateText` (its text), `ShowLine`, and `VenueLine`, the one place line on a show line: "Venue, Town, ST", each part its own link, the sans or, with `display`, the heading serif). The show cards of a list group by year or month through `cardGroups` (`src/components/ui/show/card-groups.ts`) and draw their sections through `CardSections`; a year list is the timeline `ShowTimeline` with `TimelineCard` and the `YearStrip` (HSA-385); every list of cards reads them through `getShowCards` (`src/lib/data/public/cards.ts`, the type `PublicShowCard` in `card-types.ts`), also the place and band pages' shows: a place page draws them as a `DataTable`, a band page by year with `ShowsByYear` (`src/components/ui/cards/shows-by-year.tsx`, `ShowTimeline` by year) (P13); `cardPage` and `endShowIds` (in `cards.ts`) give a record page its page of cards and its first and last show; the shared classes are `src/components/ui/styles.ts` | `src/lib/lists/lists.test.ts`; the copy detector |
| Record page frame: the skeleton of every record page (breadcrumb, header, facts row, summary, foot, JSON-LD, metadata; the "How to cite this page" line is `CiteLine` of `src/components/ui/cite-line.tsx`, drawn by `RecordPage` and the show page below the content from the page's canonical address and own title, with the words in `citeWords` of `src/lib/cite.ts`, HSA-416) | `src/components/ui/record/` (`RecordPage`, `recordMetadata`, `recordRoute` and `SideBySide` in `record-page.tsx`: round 3's header, the name in the heading serif over a neutral rule (`bandRule`: the band's colour, for a band page, P13), then the `facts` row and the body, HSA-386; the list page of each kind in `record-kinds.ts`; `Facts`, `NamedLines` and `OutsideLinks` for the sections; `FactTiles` in `fact-tiles.tsx`, the row of stat tiles). A page gives only its own sections | The browser smoke set (`tests/e2e/public-bands.spec.ts`, `public-places.spec.ts`, `public-songs.spec.ts`); the copy detector |
| Bill lines: how an act on a bill relates to Hunter's act (shared a bill; Hunter opened for them), for a band or person page and the band list's acts group | `src/lib/bills/lines.ts` (`billLinesOf`, `billLinesByBand`, pure; `showBillOf`, the bill line of one of Hunter's shows: the acts he opened for, then the others, HSA-385) and `src/lib/data/bills/index.ts` (`billLinesFor`, `allBandBillLines`: one query each, on `visibleWhere` and `countedShowWhere`; `isHunterAct`, the one test that an act is Hunter's; `SHOW_BILL_SELECT`, a show's public bill inside a show read, and `showBillFrom`, its line, with no query of its own). The words are `billLineText` and `showBillText` of the wording module | `src/lib/bills/lines.test.ts`; `tests/db/bill-lines.test.ts`; `tests/db/year-timeline.test.ts` |
| Save rules: the 23 rules of architecture 3.2, rule 24 (a citation's aspect fits its record), rule 25 (a record's date range ends after its whole start, on every type with `dateEnd*`: `dateRangeOrder` and `DATE_RANGE_TYPES` in `record-rules.ts`), rule 26 (a record's date can be, and a show's order on the date is from 1: `dateValidity`, on the date validity module), rule 27 (where a version's words are taken from: a book names its source, his performances name no source and no page, only a words version says it: `versionWordsFrom` and `wordsFromProblem` in `work-rules.ts`, HSA-366) rule 34 (the passages of one work have distinct labels, trimmed and ignoring case: `passageLabels` in `lyrics-rules.ts`, in the words of `passageLabelClashWords`, HSA-370), rule 35 (a variant that a row ticks cannot be deleted; the refusal lists each row: `rowsTickingVariant` and `variantInUseRefusal` in `lyrics-rules.ts`, which `findAttached` calls, in the words of `variantInUseHead`, HSA-371), rule 36 (a show is not deleted with its parts while a record outside it points at it: `showInUseRefusal` of the compound-actions module, run by `expandEdits`, in the words of `showInUseWords`, HSA-393) and rule 33 (a version that a row, a place or a variant uses is not deleted, with its parts or without, unless its work goes in the same save: `versionInUseRefusal` in `lyrics-rules.ts`, run by `expandEdits`, in the words of `versionInUseWords`, HSA-369) and the lyrics rules 28 to 32 in `lyrics-rules.ts` (HSA-367: a row ticks only variants of its words version, `variantTicks`; a variant changes version only while no row ticks it, `variantMoves`, in the words of `variantMoveRefusal`, which `writeEdits` runs after every edit on the variants whose version changed; a rendition has a description, `renditionDescription`; the passages of a version's places and of a variant belong to the version's work, `passageWork`; a passage that a row uses cannot be deleted, `rowsUsingPassage`, on `passageUses` and `ROW_USES` of the lyrics read module, which `findAttached` calls), each written once; which records break them | `src/lib/data/rules/` (`SAVE_RULES` and `checkRules` in `index.ts`: each rule's number, words, the record types that make the save run it, and its `check` on stored records, or `heldBy` where the edits, the save or the database hold it; the checks in `show-rules.ts`, `set-rules.ts`, `work-rules.ts` and `record-rules.ts`, which call `findOrderTies` and `baseSlug` and copy neither). `writeEdits` runs `checkRules` once, after every edit, on the records the call wrote and the groups they are in (a set's show, a segment's set, a note's attachments; `saveScope`), never on a record an edit only points at. Preview, apply, undo, the admin and the MCP tools all run them; a break refuses the save in words that name the record. An undo is refused only for a new break: a break on a record it brings back is the old state (architecture 3.4). Before a write, `fillPlaceName` gives a new show with a place, or a show moved to another place, the place's latest name when the edit names none, and `linkedSourceRefusal` refuses a change to a linked source's title or date, and `linkedCreatorRefusal` a new or deleted creator of a linked source. `ruleReport` runs every rule over the whole database: the admin page (`src/app/admin/(frame)/rules/page.tsx`, through `loadRuleReport`) and the legacy import's report call it. `databaseWords` (`database-words.ts`) says a refused check constraint or the show's place-name key in plain words (a recording's length, 1 to 100000 minutes, is a check constraint, `recordings_length_minutes_check`, so the editor and the agent's path agree; HSA-360). `setNumberOf` (`set-numbers.ts`, pure) reads a set type's number, for the show editor's set moves, rule 9 (`isMainSetType`) and the legacy import. Rule 18 folds match spellings with `foldName`, as search does, and its words never quote one. Runs under Node too, for the import: no alias import at run time | `tests/db/save-rules.test.ts`; the rows of section 3.2 in `docs/test-map.md` |
| Admin modal: the one frame of every overlay that asks the curator to finish something (HSA-408) | `src/components/admin/ui/modal.tsx` (`Modal`: a native `<dialog>` opened with `showModal`, so the page behind is dimmed and inert; Escape and the × close it unless `busy`; focus goes to the first control or the one marked `data-autofocus`, and back to the opener). Review and save in every editor goes through `ServerReviewPanel` (`src/components/admin/drafts/server-review-panel.tsx`), the promote flow's review through `PromoteReview`; the citation form takes it too (HSA-407). A row's delete confirm stays inline: it is a one-line question beside its row, and the curator keeps the row in view | `tests/e2e/admin-modal.spec.ts`; the copy detector |
| Editor panel: the part every record editor shares (page text, public mark, notes, citations, outside IDs, references, old addresses, past changes), how its rows become the edits of the shared save, and how an editor's form is framed | `src/lib/records/` (`panel-edits.ts`: `panelEdits`, `panelValues`, `externalIdEdits`: the edits of a record's outside IDs (a create, an update of the system or value, a delete), which every record editor and the show editor's record panel call (HSA-360); `edit-values.ts`: `rowEdits`, `dateParts`, `changedFields`; `note-edits.ts`: `noteStepEdits`, the one step from a note to its edits (trimmed text compared with trimmed; the caller decides over its whole draft whether a removed note leaves no attachment), called by `panelEdits` and by the show editor's record panel; `instrument-edits.ts`: `instrumentEdits`; `lineup-entry-edits.ts`: `entryCreateEdits`, `entryUpdateEdits`, `entryDeleteEdits`, a lineup entry with its instruments, called by the band editor and the show draft; `panel-rows.ts`; `panel-aspects.ts`, no database); `src/lib/data/records/panel.ts` (`readPanel`, a fixed number of queries) and `change-lines.ts` (`changeLinesOf`, the one reader of a record's change lines, `changeLine`, one change as one line, which the show editor's History tab reads too; `recentChangeItems`, the newest 5 changes of each record read in the database, in at most 6 queries whatever the number of records, which the lyric page's panels use); `src/components/admin/record-editor/` (`EditorForm`, `PanelSections`, the controls; `ExternalIdList` in `panel-links.tsx`, the one outside-ID control: each row's system and value, Remove, and "Add an outside ID", in every record editor and in the show editor's record panel, HSA-360; `PageTextField` in `panel-text.tsx`, the one page-text box with its Markdown preview, also used by the record footer `RecordFooter` of `src/components/admin/record-panel/record-footer.tsx`, on the show, a set, a row, an entry and a mention, HSA-358). The work, person, band, place and source editors all call them. A new record's page text and public mark: `NEW_RECORD_PANEL_FIELDS` of the visibility module (`src/lib/data/visibility/filters.ts`). The record panel of the show editor (HSA-337), on the show, each set and the opened row: `src/lib/records/record-panel.ts` (pure: a record's notes and mentions as a draft, `addNote`, `addMention` and the other steps, and `panelChanges`, the changes they make for the shared save; `NoteRules`, what the whole draft decides about a note that records share; a note's public mark through `publicMarkField`); `src/components/admin/record-panel/` (`RecordPanel`: notes with a Markdown preview and the other records a shared note is attached to, mentions with kind, record, said by and how sure, outside IDs (edited in the draft where the editor gives the systems, `linkSystems`: the show editor, HSA-360; else listed), and a "Changes to this …" link that opens the History tab on the record (HSA-357, *Show history* row)); a past change with its Undo is `ChangeItem` of `record-panel.tsx`, which the lyric page's History tab lists; the show draft keeps one panel per stored record (`src/lib/shows/draft-panels.ts`), each bill row, lineup entry, singer entry and recording (`rec-<id>`, HSA-360) too, opened from the entry's ⋯ menu (`EntryMenu`, HSA-352: the shared one is `src/components/admin/record-panel/entry-menu.tsx`, on the ⋯ button `MoreMenu` of `src/components/admin/ui/row-menu.tsx`, which a lyric place uses too, HSA-370; the show editor's `src/components/admin/show-editor/entry-menu.tsx` ties it to its draft); a deleted entry goes with its citations, notes and mentions (`rowRemoval`, a delete `withParts`); a note shared by several records is one value in the draft (an edit in any panel edits every copy, one update), and removals of one Note, with the deletes that take its other attachments, save together; read by `readPanels` (`src/lib/data/shows/edit-panels.ts`) on the shared reader `readRecordPanels` (`src/lib/data/records/record-panels.ts`, a fixed number of queries, the citations of each record too; the show editor reads no change lines since HSA-357), which the lyric page reads each version's panel with (HSA-369) | `src/lib/works/work-edits.test.ts`, `src/lib/people/person-edits.test.ts`, `src/lib/bands/band-edits.test.ts`, `src/lib/places/place-edits.test.ts`, `src/lib/sources/source-edits.test.ts`, `src/lib/records/lineup-entry-edits.test.ts`, `src/lib/shows/draft-panels.test.ts`; `tests/db/work-editor.test.ts`, `tests/db/person-band-editors.test.ts`, `tests/db/place-source-editors.test.ts`, `tests/db/show-editor.test.ts` → "the record panel"; `tests/db/editor-mcp-sync.test.ts` (entries, HSA-352); `tests/e2e/admin-show-panel.spec.ts`, `tests/e2e/admin-show-entry-menu.spec.ts`; the copy detector |
| Editor reads: one read of a record for its editor, with its `rev`, in a fixed number of queries | `getWorkEditData` (`src/lib/data/works/edit.ts`, rows in `edit-rows.ts`), `getPersonEditData` (`src/lib/data/people/edit.ts`), `getBandEditData` (`src/lib/data/bands/edit.ts`), `getPlaceEditData` (`src/lib/data/places/edit.ts`), `getSourceEditData` (`src/lib/data/sources/edit.ts`): each reads the shared panel through `readPanel`. `getShowEditData` (`src/lib/data/shows/edit.ts`) reads a show and what hangs from each segment (`collectParts` of the compound-actions module), and its recordings with every field, where each citation that names one is and how many saved changes name it as evidence (`readRecordings`, `edit-recordings.ts`, five queries; HSA-360). The show draft's recordings are `src/lib/shows/draft-recordings.ts` (pure: `addRecording`, `patchRecording`, `removeRecording`, `recordingChanges`, `deleteRefusal`: a recording that a citation or a saved change names is not deleted; `recordingLine`, the Recordings section's line), drawn by `src/components/admin/show-editor/recordings-section.tsx`. The MCP `get_record` reads a show's sets and segments with their own fields (HSA-348), bill, lineup entries, vocal entries and mentions through it, and each segment's lyric records: the passages covered in order, the variant ticks and the renditions (HSA-368) (`showPartsForAgent`, `src/lib/data/shows/agent-parts.ts`). The agent's read selects the lyric records itself (`LYRIC_RECORDS_SELECT` and `lyricRecordsOf` of `edit-segments.ts`), so the editor's client payload never carries them (HSA-369). `getLyricsEditData` (`src/lib/data/lyrics/editor.ts`) reads a work's lyric page on `getLyricsData` of the lyrics read module (HSA-369) | `tests/db/work-editor.test.ts`, `tests/db/person-band-editors.test.ts`, `tests/db/place-source-editors.test.ts`, `tests/db/show-editor.test.ts`, `tests/db/mcp-show-parts.test.ts`; `src/lib/shows/draft-recordings.test.ts`, `tests/db/editor-mcp-sync.test.ts` → "a recording with every field" (HSA-360); `tests/e2e/admin-show-recordings.spec.ts` |
| Lyrics read: a work's whole lyric state for the agent, and which rows use a passage, a variant, a version or a rendition (HSA-368) | `src/lib/data/lyrics/` (`getLyricsData` in `read.ts`: the work with `displayVersionId`, its versions with every field, the book and page the words are taken from, the citation counts by aspect, what each is based on, its places in order and its variants with the rows that tick them (`usedAt`, worded by `usedAtWords` of the wording module: "used at no show"), its passages with where each is used (and, HSA-370, the rows that use each, in show order, with the linking record and the row line by song), the page text and public mark of each place and passage, and of each variant (HSA-371), and the renditions of its rows in show order; a fixed number of queries. `lyricUses` in `uses.ts`: the rows that use one record, in show order, each named by `rowLine` of the labels module and with the records that link it, one link for each column (a row whose words and tune both come from a version links it twice); null when no record of that type has the ID, so `lyric_uses` answers not found and never "no rows" (HSA-369); `passageUses` and `ROW_USES`: the one list of how a row uses a passage, which save rule 32's `rowsUsingPassage` and `findAttached` read too; relative imports, so the save rules run it under Node). The MCP tools `get_lyrics` and `lyric_uses` call them | `tests/db/mcp-lyrics.test.ts` (the shape and the query count; an unknown ID; a row that links a version twice); `tests/db/save-rules.test.ts` → "rule 32"; `src/lib/data/wording/passages.test.ts` → "usedAtWords" |
| Lyric page draft: a work's versions of the words and of the tune, what each is based on, the standard version, and when a version can be deleted (HSA-369) | `src/lib/lyrics/` (pure; it never imports `src/lib/shows/`: `draft.ts`: `LyricsDoc`, `draftOfLyrics`, the steps `addVersion`, `patchVersion` (a tune version, or words not from a book, clears the book and page: rule 27), `addBasis`, `removeBasis`, `setDisplay`, `removeVersion` and `restoreVersion`, `patchPanel`, and `deleteRefusal`: a version waits while a row, place or variant uses it; `draft-changes.ts`: `lyricsChanges`, the changes in the order the edits run, a new version a `create` with its key as `ref`, the default after the versions it names, a delete `withParts` after the default is cleared; `ROWS_KEEP_THEIR_VERSION`, what the review says when the standard changes). Places and passages (HSA-370): `draft-places.ts` (`insertPlace`, `patchPlace`, `removePlace`, `movePlace`, `movePlaceTo`, `splitPlace` (the first part keeps the passage; `alsoOthers` splits its other places too), `joinPlaces` (the second passage goes when nothing else uses it), `addPassage`, `patchPassage`, `removePassage`, `restorePassage`, `passageDeleteRefusal`, `rowsOfPassage`, `draftRelabels`, `labelOf`); `draft-place-changes.ts` (`placeChanges`, `passageChanges` with the one "Labels: …" change `LABELS_CHANGE_KEY`; a place's position is unique in its version, so its positions come from `uniquePositions` of the list positions module). Variants (HSA-371): `variant-types.ts` (the shapes, re-exported by `draft.ts`); `draft-variants.ts` (`declareVariant`, `patchVariant` (a change of `versionKey` is a move), `addVariantPassage`, `patchVariantPassage` ("Left out" clears the words), `addNewPassageTo` ("Added" with a new verse, labelled by `newPassageLabel`; the line shows the label in a field, HSA-374), `removeVariantPassage`, `removeVariant`, `restoreVariant`, `variantMoveLock` and `variantDeleteRefusal` (while rows tick it, in the save's words of rules 29 and 35), `variantsOf`, `variantVersionChoices`); `draft-variant-changes.ts` (`variantChanges`: a new variant a `create` with its key as `ref`, its lines after it, a removed line deleted before any new line, a line that takes another stored line's passage deleted and made again after the updates in place, so a swap never names a passage twice (HSA-374), a deleted variant a delete `withParts`); `variantsOfPassage` (`draft-places.ts`): a passage a variant of the draft names waits for its delete. The change shapes every draft builds (`Edit`, `Change`, `diffLines`) are neutral: `src/lib/changes/draft-change.ts`, which the show draft re-exports. The page is `src/app/admin/(frame)/[kind]/[id]/lyrics/page.tsx` (`?declare=1`, with `&version=<id>`, opens it with a new variant declared), its parts `src/components/admin/lyrics-editor/` (the controls the place, passage and variant share are `lyric-controls.tsx`, with `Band`, a version's band, and `WaitList`, what a step waits for, HSA-376) | `src/lib/lyrics/draft.test.ts`, `draft-places.test.ts`, `draft-variants.test.ts`; `tests/db/lyrics-editor.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "the same version edit gives the same rows through the lyric page's draft and through the agent (HSA-369)"; `tests/e2e/admin-lyrics-versions.spec.ts`, `admin-lyrics-places.spec.ts`, `admin-lyrics-variants.spec.ts` |
| Passage labels: what a passage is called after a change of role or order (HSA-370; question 3: code proposes, the review lists them before anything is renamed) | `src/lib/lyrics/labels.ts` (`proposeLabels`, pure: by role and the order the version shown by default first sings each passage, "verse 1" to "verse n", "chorus" for a single one else "chorus 1" to "chorus n", the same for refrain and bridge; no role, "other" or not placed keeps its label; only the labels that change; `newPassageLabel`: the label of a plain passage made from a show's row, "verse 3" after two verses, else the first free number, HSA-372; `passageLabelKey`: the one comparison of two labels, trimmed and ignoring case, which save rule 34 and the legacy import's lyrics file also call, HSA-396). The lyric page's draft calls it through `draftRelabels` (`src/lib/lyrics/draft-places.ts`) only once a role or the standard order changed; the relabel builder `relabelEdits` (`src/lib/data/compound/lyrics.ts`) calls it for the MCP `preview_action` `relabel_passages`. The words are `relabelWords` of the wording module | `src/lib/lyrics/labels.test.ts`; `tests/db/lyrics-editor.test.ts` → "the relabel builder renames by role and order, and Undo brings the old labels back"; `tests/db/editor-mcp-sync.test.ts` → "relabelling: …"; `scripts/import-legacy/lyrics-file.test.ts` (two labels of one work) |
| List positions: the stored position of each entry of an ordered list whose positions are unique (a version's places, a row's passages covered; HSA-372) | `src/lib/order/list-positions.ts` (`uniquePositions`, pure: stored entries keep their numbers while they stay in order; otherwise every entry is numbered above the highest stored number, so a reorder never lands on a number another entry holds, for the save and its Undo). The lyric page's place changes and the show draft's `lyricChanges` call it. A move in such a list (a drag, Alt ↑ and Alt ↓) is `moveItem` of `src/lib/order/move-item.ts` (pure; `movePlaceTo` and `moveEntryTo` call it, HSA-394) | `src/lib/lyrics/draft-places.test.ts`; `src/lib/shows/draft-lyrics.test.ts`; `src/lib/order/move-item.test.ts`; `tests/db/show-editor.test.ts` → "words and notes" |
| Promoting variants into a version: what the new version holds, which rows move to it, and what a partial row needs to move (HSA-375; question 5's correction and round 4 of the lyrics design review) | `src/lib/lyrics/promote.ts` (pure: `planPromotion`, the places of the new version (`promotedPlaces`: the old places, stanza ticks and words, each promoted variant's words at its passage, a left-out passage with no place, a passage a variant adds at the end, `clashes` where two variants give one passage different words and `words` gives none) and the rows (`planRows`: full when a row ticks every promoted variant and no other; partial otherwise, with the passages where he sang the old words, `renditionPassages`, and the ticks a move loses); `promotionProblems`, every refusal; `promotionEdits`, the edits of one changeset: the new version, based on the old one, from his performances, cited by recording, nothing else copied, and each moved row; `unusedAfter`). The builder `promoteVariants` / `promoteVariantsEdits` (`src/lib/data/compound/lyrics.ts`) reads the old version and its rows in show order for the MCP `preview_action` `promote_variants` and the lyric page's promote flow (HSA-376). The plan's words are `promotionPlanWords` (`src/lib/data/wording/promote.ts`). A partial row stays unless its choice moves it; the variants always stay on the old version; the standard version changes only when the input asks (`standard`: "Make this the standard version", off by default; it moves no other row, HSA-376). The lyric page's three steps (HSA-376): `src/lib/lyrics/promote-flow.ts` (pure: the curator's choices, `promoteInputOf`, the one input the page sends, with the fields of `promote_variants` (`promoteFields` of `src/lib/validation/lyrics.ts`, which the MCP schema uses too); `editWords`, a hand edit marked "edited"; `clashTexts`; `tickCounts`, the tick bar's counts, on `planRows`); step 2's read `promotionForm` and the save `savePromotion` (`src/lib/data/lyrics/promote.ts`, on the builder's own read `promoteSource`; the Server Actions in `src/app/admin/(frame)/lyrics/promote-action.ts`); the parts `src/components/admin/lyrics-editor/promote-flow.tsx` (`usePromotion`), `src/components/admin/lyrics-editor/promote-ticks.tsx`, `src/components/admin/lyrics-editor/promote-version.tsx` and `src/components/admin/lyrics-editor/promote-review.tsx`. The input carries `reviewed` (the full and partial rows the curator saw): the builder refuses when its plan has other rows, a name the work already has, and empty words, on both routes. A row's link is `rowHref` (`src/lib/data/lyrics/editor.ts`). While the flow is open, the left column is locked and the promotion keeps its own evidence choice. A promotion always saves on its own: it waits for the page's own unsaved changes, and opened from a show it keeps the show's draft, saves, and goes back to the show | `src/lib/lyrics/promote.test.ts`, `promote-flow.test.ts`; `tests/db/promote-variants.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "a promotion: …"; `tests/e2e/admin-lyrics-promote.spec.ts` |
| A rendition made a variant: what the variant takes from the rendition, what moves to it, and what the rendition's "which time" adds (HSA-374; question 4 of the lyrics design review) | `src/lib/lyrics/rendition-variant.ts` (pure: `convertProblems`, every refusal; `convertEdits`, the edits of one changeset: the row's words version when it names none, the new variant (`NEW_VARIANT_REF`) with the rendition's description, first known from, origin with how sure, page text and public mark, and its passage with how (none is "Changed") and words; or an existing variant of the row's words version; the tick; each citation moved, a rendition aspect turned into the variant's (`variantAspectOf`); each note attachment made again on the variant; each mention repointed; the rendition's delete; `convertDescription`; `variantsForRendition`, the variants "Use variant … instead" offers: those that change the rendition's passage). The builder `convertSource` and `renditionToVariantEdits` (`src/lib/data/compound/lyrics.ts`) read the records for the MCP `preview_action` `rendition_to_variant` and for the lyric page. The page's form reads `renditionVariantForm` and saves through `convertRendition` (`src/lib/data/lyrics/rendition-variant.ts`, on `saveBuiltEdits` of the shared save, the Server Actions in `src/app/admin/(frame)/lyrics/rendition-variant-action.ts`, the input `renditionVariantInputSchema` in `src/lib/validation/lyrics.ts`), from the rail's ⋯ on a rendition (`RenditionVariantForm`, `src/components/admin/lyrics-editor/rendition-variant-form.tsx`). It saves on its own, so it waits while the draft has unsaved changes. The words are `src/lib/data/wording/rendition-variant.ts` (`variantDescriptionOf` and `whichTimeOnlyWords`: "(the second time only)", `WHOLE_PASSAGE_WORDS`, `convertWords`, `renditionVariantRefusal`) | `tests/db/rendition-to-variant.test.ts`; `src/lib/data/wording/rendition-variant.test.ts`; `tests/db/editor-mcp-sync.test.ts` → "a rendition made a variant: …"; `tests/e2e/admin-lyrics-convert.spec.ts` |
| The shared save: every change from the admin, the MCP tools and undo is one list of edits, previewed, then applied as one changeset | `src/lib/data/changes/` (`previewChanges` in `preview.ts`; `applyChanges` and `applyPreviewById` in `apply.ts`; `writeEdits` in `write-edits.ts`, the one writer, with the version check `findConflicts`; `undoItems` in `undo-items.ts` and `previewUndo` in `undo.ts`; `saveAdminChanges` in `admin-save.ts`, the admin's way in). The actor gives the path and the limits (`writePathOf`, `src/lib/roles.ts`) | `tests/db/admin-save.test.ts`, `tests/db/agent-changes.test.ts`, `tests/db/write-roles.test.ts`, `tests/db/undo.test.ts`, `tests/db/undo-restore.test.ts` |
| Server drafts and the review step: where an editor's unsaved work is kept, and what the admin reads before a save | `src/lib/data/drafts/index.ts` (`loadDraft`, `saveDraft` and `discardDraft`, which say whether they made or removed a row, so the rail badge is read again only then; `listDrafts`, which names each draft by its record with one `findMany` per kind; the key in `src/lib/validation/drafts.ts`, whose kinds include `lyrics`, a work's lyric page, HSA-369); `src/components/admin/drafts/` (`useKeptDraft`, the one hook every editor keeps its draft through; `useServerReview` and `ServerReviewPanel`, the review step); `previewAdminChanges` and `applyAdminPreview` in `src/lib/data/changes/admin-save.ts`; `previewReadout` in `src/lib/data/changes/pending.ts`, the cards of an editor's review and of an agent's open preview. An agent's proposal in the show editor (HSA-232): `openProposalsForShow` (same file: the agent's open previews that touch the show, rebuilt as the preview's page rebuilds them, with the records each writes), drawn by `ProposalDrawer` (`src/components/admin/show-editor/proposal-drawer.tsx`, under the top bar where the review opens; Apply and Discard of the whole proposal through `applyProposalAction` and `discardProposalAction` of `src/app/admin/(frame)/changes/pending/actions.ts`; Apply waits while the draft has unsaved changes) and marked in place by `proposalMarks`; "Copy into my draft" (HSA-395) reads the show before and after the proposal in one trial run that rolls back (`trialOf`, same file, the one trial run of a stored plan, which the preview's page reads its cards from too), with its evidence, the records it writes and the fields each writes (`proposalOutcome`, same file; `readProposalForCopyAction`), and `copyProposal` (`src/lib/shows/draft-proposal.ts`, pure) puts the difference into the draft value by value as the draft's own edits (a new record of the proposal is a new record of the draft; a deleted one is marked removed; the version stays the one the draft read), refuses a record the draft does not hold, a move to another list, notes on a new record, or a written field that the merged draft's own edits would lose, and keeps the draft's value where both changed it (or both reordered, or the proposal changes a row the draft removed) as a conflict in `DraftDoc.conflicts`, which `settleConflict` settles (keep mine, or take the agent's) and the review lists before any save (`buildChanges` stays the one differ); the agent's evidence becomes the draft's through `choiceOfEvidence` (`src/lib/evidence-choice.ts`; differing evidence of an open draft is a conflict too, worded by `evidenceWords`); the drawer keeps the merged draft and discards the proposal in one transaction (`keepCopiedProposal`, `keepCopiedProposalAction`), and the editor adopts the draft only after that succeeds (`src/lib/shows/proposal-marks.ts`, pure: the line of each record it writes, or the line it hangs from, and its new rows by sort key), with `ProposedWord` and `proposedClass` of `src/components/admin/drafts/marks.tsx`; the warnings of a preview that cannot be applied are `PreviewWarnings` (`src/components/admin/preview-warnings.tsx`) | `tests/e2e/admin-drafts.spec.ts`; `tests/db/review-step.test.ts`; `tests/db/pending-preview.test.ts`; `src/lib/shows/proposal-marks.test.ts`; `src/lib/shows/draft-proposal.test.ts`; `src/lib/evidence-choice.test.ts`; `tests/db/proposal-copy.test.ts`; `tests/e2e/admin-show-proposal.spec.ts` |
| One draft for a show and its lyric pages (HSA-373; lyrics design review, question 1): a work's lyric page opened from a show row keeps its draft inside the show's draft, the order its changes save in with the show's, and the links between the row and the page | `src/lib/drafts/joined.ts` (pure; the module that composes the show draft and the lyric draft; `src/lib/shows/` holds the part only as an opaque `DraftDoc.lyrics` and never imports it: `JoinedLyrics`, the part under the show draft's `lyrics[<work ID>]`; `joinedChanges`, the lyric changes first under the work's key and `ref` prefix (`joinedKey`, `lyrics12:var-new3`), then the show's changes from `buildChanges`, then a lyric delete of a variant, version or passage, after the rows let go; one work's changes need each other, so they save together; `showDraftChanges`, the one list the show editor and the lyric page both review and save; `draftVariantsOf`, a declared variant a row of its words version can tick (`tickVariant` with its `ref`); `rebaseLyricParts`; `rowPlaceWords` ("set 1, row 2"); `joinedLyricsHref` and `showRowHref`). `openKeptShowDraft` (`src/lib/shows/draft-kept.ts`) opens a kept show draft for both pages; `KeptDraftLink` (`src/components/admin/drafts/kept-draft-link.tsx`) keeps the draft, then loads the other page afresh. `editedShowLine` (labels module) words the show in the lyric page's bar | `src/lib/drafts/joined.test.ts`; `tests/db/lyrics-editor.test.ts` (one changeset holds both); `tests/db/editor-mcp-sync.test.ts` (HSA-373); `tests/e2e/admin-show-lyrics-draft.spec.ts` |
| Recently added: which shows count as added after the import, newest first (HSA-387) | `src/lib/data/changes/added.ts` (`addedShowIds`: a show an applied changeset created, not by the import's path or its admin user `IMPORT_ACTOR_EMAIL` of `src/lib/changes/import-actor.ts`, which the import's reviewed actions also use; an undone creation does not count; only shows in the show index stay). The homepage reads it through `getPublicHome` (`src/lib/data/public/home.ts`: On this day, Recently added and the shows index in three parallel reads), and draws the cards with `TimelineCard` and the years with `YearStrip` | `tests/db/home.test.ts`; `tests/e2e/public-home.spec.ts` |
| Show history: which saved changes belong to a show and its records, and who made each (HSA-357) | `src/lib/data/shows/edit-history.ts` (`showHistory`: every applied or undone change to the show, its sets, rows, bill, lineup and singer entries and recordings (HSA-360) and what hangs from them (page text, notes, mentions, citations, outside IDs, instruments, passages, variants), found by the record's ID or by the parent its stored state names, so a deleted record keeps its changes; filtered by who and by one record; newest first, `HISTORY_PAGE` = 20 at a time; five queries whatever the number of records or changes) and `src/lib/changes/authors.ts` (`changeAuthor`: you, an agent, the import (its path or `IMPORT_ACTOR_EMAIL`, as `addedShowIds`) or another admin; `authorMatches`; pure). The show editor's History tab (`src/components/admin/show-editor/history-rail.tsx`, `history-item.tsx`) reads it through `showHistoryAction` and undoes through `checkUndoAction` and `undoInPlaceAction` (the one undo function); every "Changes to this …" link and menu item opens the tab on its record | `tests/db/show-history.test.ts`; `tests/db/show-editor.test.ts`, `tests/db/editor-mcp-sync.test.ts`; `tests/e2e/admin-show-history.spec.ts` |
| Change lines: the short list of changes (applied, undone, pending), one line each, for the MCP `list_changes` | `src/lib/data/changes/recent.ts` (`recentChanges`, `pendingChanges`: one query each; the pending list is `listPendingPreviews`) and `src/lib/changes/line-text.ts` (`changeLineText`, pure). The full readout stays in `src/lib/changes/readout.ts` | `tests/db/mcp-find-and-list.test.ts` |
| Hunter's key: it never changes, and no other person takes it | `checkHunterKey` in `src/lib/data/changes/write-edits.ts`, on `isHunterKey` of `src/lib/people/hunter.ts`. Every write path calls it (admin, agent, undo) | `tests/db/person-band-editors.test.ts` → "refuses to change Robert Hunter's key, and to give his key to another person" |
| A new person, place or band made inside another editor (HSA-326, item 152; HSA-335): the key from the name, the `ref` that ties the person to the row that uses them, and the "+ new person" control | `keyFor` in `src/lib/data/addresses/slugs.ts` (beside the slug rule: the name as a slug, a taken key gets the first free number; `KEY_MADE_FROM` and `keyMadeBySave`: the types whose key the save makes, a person from its name and a source from its title, HSA-401) and `fillRecordKey` in `src/lib/data/addresses/record-key.ts` (the save calls it for a person or a source created with no key, inside its transaction, so Hunter's key is never taken). The draft side is `src/lib/people/new-person.ts`: a new person is a negative `personId` with the typed name as the label; `personValue`, `newPersonEdit` and `newPeopleOf` turn it into a `create` with a `ref` and a row that points at it. The lineup, bill (`buildChanges`) and credits (`buildWorkEdits`) call them, and `RecordPicker` / `PersonField` take `onNew` for the one control ("+ new person", "+ new place", "+ new band"). A caller never makes a key or sends one. **A new place or band made inside the show editor (HSA-335)** is `src/lib/records/new-records.ts`: what each needs to exist (a band: its name; a place: a `Place` with one `PlaceName` at position 1), the placeholder ID and the `ref` the show points at (`recordValue`, `placeNameValue`, `newRecordEdits`), and `typedName`, the typed name as every new record keeps it. The show draft (`showChange`, `newRecordChanges`, `settleNewRecords` in `src/lib/shows/draft-show.ts`) makes them in the same save, before the show change, only while the show uses them; the save gives them their slugs. **A new band as a bill act (HSA-354)** takes the same path: `newBandNamed` gives one band for one typed name (the show's own new band is `NEW_RECORD_ID`; the bill's others count down from -2, each with its own `ref`), `newBandsInDraft` lists them, and the bill entry needs the band's change (`newBandChangeKey`) | `src/lib/data/addresses/slugs.test.ts` → "the key of a new person"; `tests/db/new-person.test.ts`; `tests/db/new-place-band.test.ts`; `src/lib/shows/draft-lineup.test.ts`; `src/lib/shows/draft-show.test.ts` → "a new place or band"; `src/lib/works/work-edits.test.ts`; `tests/e2e/admin-show-facts.spec.ts`; a new source made in the cite form (HSA-407): `src/lib/citations/cite.test.ts`, `tests/e2e/admin-cite-secondhand.spec.ts` |
| Compound actions: delete with parts, merge, segment moves, set split and join: each builds the edits of one change for the shared save | `src/lib/data/compound/` (`parts.ts`: `PARTS`, what hangs from each record type, and `collectParts`, the one walk, which the show editor's "what a delete takes" list also reads; `delete.ts`: `deleteEdits`; `merge.ts`: `mergeEdits`; `detail-rows.ts`: `repointDetailRows`, the detail rows with no version number that a merge moves; `moves.ts`: `moveSegmentEdits`, `splitSetEdits`, `joinSetsEdits`; `expand.ts`: `expandEdits`, which `previewChanges` runs first, so `withParts: true` and `mergeInto` on a delete become the whole list in the stored plan; `show-uses.ts`: `showInUseRefusal`, rule 36, which `expandEdits` runs on a show's delete with parts (a citation or a mention on a record outside the show, or a change's evidence, that names the show or a record of it, each named by `describeTarget`; HSA-393); `actions.ts`: the input of the MCP `preview_action` tool; `lyrics.ts`: `relabelEdits`, its `relabel_passages`, HSA-370; `promoteVariantsEdits`, its `promote_variants`, HSA-375; `renditionToVariantEdits`, its `rendition_to_variant`, HSA-374) and `src/lib/compound/` (pure: `moves.ts`: `planMove`, which never changes a segue: `joinsNext` stays as it was in every move, step, split and join; `set-break.ts`: `planBreak` and `planJoin`, which the draft's setbreak and join also call; the draft's moves call `planMove`, and its sort keys come from `planMove`; `kinds.ts`: `MERGEABLE_TYPES`, `mergeRefusal`; `merge-names.ts`: `mergedNames`, the other names a merge leaves on the survivor, HSA-403). The legacy import's last step (`scripts/import-legacy/step-actions.ts`, from the reviewed list's `REVIEWED_ACTIONS`) merges a show and moves a segment through these builders and `saveAdminChanges`, as its own admin user, and has no write code of its own | `tests/db/compound-actions.test.ts`, `tests/db/compound-moves.test.ts`, `src/lib/compound/compound.test.ts`, `tests/db/import-legacy.test.ts` |
| Citation aspects: which kind of record an aspect may cite (a show, a set or a segment for the show editor's aspects) | `src/lib/citations/aspects.ts` (`ASPECT_KINDS`, `aspectRefusal`; pure, no imports). Save rule 24 (`citationAspect` in `src/lib/data/rules/record-rules.ts`) calls it, so the admin, the MCP tools and undo refuse a citation on the wrong kind of record. The older aspects are not yet held to a kind. An aspect's words are `aspectWords` of the wording module | `src/lib/citations/aspects.test.ts`; `tests/db/save-rules.test.ts` → "rule 24" |
| Citing one fact in the show editor (HSA-230), or the whole record (HSA-355): which facts a mark can cite on a show, a set and a row, and on a version of the lyric page (HSA-369), a variant (HSA-371: first known from and its origin) and a row's rendition (HSA-372: the same two facts); a citation in the draft; the draft's evidence as a citation's support; the date it was cited; the changes a citation makes | `src/lib/citations/cite.ts` (pure: `CITED_FACTS`, the aspects of each kind of record, in the editor's order, the whole record (null) first; `PanelCitation`, kept in each record panel of the show draft, with its place, `citedOn`, private `excerpt` and strength `note`; `addCitation`, `editCitation` (its fact stays), `removeCitation`, `citationsOf`, `valuesOf`; `citationCount`, a record's citations that stay, the count on a setlist row's line; `citedByOfEvidence`, the draft's evidence as the support, never own knowledge; `lastUsedSources`, the sources of the user's recent evidence, newest first, that the form offers before a search; `citedOnProblem`, a cited-on date that cannot be, on `partialDateProblem` of the date validity module; `citationChanges`, a create, an update of the columns that differ, or a delete for the shared save, with its columns from `citationFields` and `citationColumns` (`src/lib/records/edit-values.ts`, the one builder the record editors use too, so they get cited on and the excerpt as well), so a citation added and removed again, or edited back, is no change; the words are `factWords` and `factOf` (`aspectWords`; "the whole of set 2"), `citationLine`, `citationDetails` and `citedByLabel` (`evidenceWords`, the one phrasing of a change's evidence, `src/lib/data/wording/evidence.ts`)). `panelChanges` of the record panel calls `citationChanges`; `readPanels` reads each record's citations. A bill row and a lineup entry (show, set or segment level) cite their own record, with the aspect the Sources view reads (`SHOW_BILLING`, `SHOW_LINEUP`; HSA-346): each has a full record panel (`bill-<id>`, `lu-<id>`; HSA-352), and `rowRemoval` (`src/lib/shows/draft-panels.ts`) deletes a deleted row with its stored citations in the row's change. A singer entry of a whole song cites who sang (`SEGMENT_VOCALS`) on its own record the same way (`vo-<id>`; HSA-352). A stored mention cites its whole own record (aspect null) from its cite mark in the record panel (`ref-<id>`, `mentionPanelKey`; HSA-358). The "Setlist" line above set 1 and "The bill" heading cite the show (`SHOW_SETLIST`; `SHOW_BILLING`, the same fact as "Billed as"; HSA-350). One mark and one form for every fact: `src/components/admin/citations/` (`CiteMark`: the mark, filled with a count and a hover list once cited; the form opens in the shared `Modal` (HSA-407), because a field's column is too narrow, and the list floats under the mark, narrower than a column; `CiteForm`: the fact's citations with their details, Edit and Remove, then a new one: Source · Recording · Contributor only, with "Relayed by (optional)" beside a picked source or recording (a secondhand report, item 132: the source and the person who relayed it in one citation), then place, cited on, private excerpt and how strong; it starts from the draft's evidence; the show editor's form offers "+ new source" and "+ new person", kept in the draft until the save: `src/lib/sources/new-source.ts` (`newSourceNamed`, `newSourceEdit`, `sourceValue`; the same shape as `new-person.ts`, both on `newNamed` and `newOf` of `src/lib/records/new-records.ts`), `newPeopleInDraft` counts a citation's contributor, and `citationChanges` needs the new records' changes first). A "Cite the whole …" panel stays in the flow of its row, set or show. The show editor ties them to its draft once (`src/components/admin/show-editor/cite.tsx`: `Cite` for a mark, `RecordCite` for "Cite the whole row…", "Cite the whole set…" and "Cite the whole show…" in the row ⋯, set ⋯ (`set-menu.tsx`) and Show ⋯ (`top-bar.tsx`) menus; `BulkCiteForm`, the same form in bulk mode for the ticked rows' "Cite ticked…", which adds one citation to each stored ticked row through `citeEach` (`src/lib/shows/draft-panels.ts`; HSA-359)). `readPanels` reads `citedOn` and `excerpt`; the show's recordings come with the editor's data (`recordings`). A source is found through the picker's `source` kind and a contributor through its `person` kind (`searchPicker`, on `matchNames`) | `src/lib/citations/cite.test.ts`; `src/lib/shows/draft-panels.test.ts` → "citations of one fact"; `tests/db/show-editor.test.ts` → "citing one fact"; `tests/db/editor-mcp-sync.test.ts` → "each kind of citation saves with every field"; `tests/e2e/admin-show-cite.spec.ts` |
| Pages with real content: which pages the main menu and the sitemap link (a list page with a public record; a public guide page with a body) | `src/lib/data/menu/index.ts` (`pagesWithContent`, a few cheap reads on `visibleWhere`, once per request; `linkedItems` cuts `MAIN_NAV`, which keeps only labels and order; `listPathsWithContent` for the sitemap). `SiteFrame` and `src/app/sitemap.ts` both read it | `tests/db/menu.test.ts` |
| Page metadata and structured data: a public page's title, description, canonical link, Open Graph card and index rule, all from the one site origin; the JSON-LD of each entity type (HSA-397) | `src/lib/seo/page-metadata.ts` (`pageMetadata` on the request's origin, `metadataFor` pure; every public page and `recordMetadata` call it); `src/lib/json-ld.ts` (`jsonLdText`, the one escape; one builder per type: `showJsonLd`, `setlistJsonLd`, `workJsonLd`, `songListJsonLd`, `placeJsonLd`, `bandJsonLd`, `personJsonLd`, `sourceJsonLd`, `breadcrumbJsonLd`); the origin is `siteOrigin` of `src/lib/site-url.ts`. Labels and dates come from the wording and labels modules; no builder reads lyric text | `src/lib/seo/page-metadata.test.ts`; `src/lib/json-ld.test.ts`; `tests/e2e/seo.spec.ts` |
| Records: one read per record kind, once per request | `getPublicShow`, `getPublicWorkPage`, `getPublicPlacePage`, `getPublicBandPage` and `getPublicPersonPage` in `src/lib/data/public/`. Each wraps its read in React `cache`, so `generateMetadata` and the page share one read; the two call it with the same arguments | `tests/db/membership.test.ts` (the second call runs no query) |

## 1. Where code goes

| Folder | What goes there |
|---|---|
| `src/app/` | Routes only: pages, layouts, route handlers, Server Actions. Keep them thin. |
| `src/lib/data/` | The data access layer: one file per entity, all Prisma reads and writes. |
| `src/lib/validation/` | Zod schemas for input, shared by forms, Server Actions and API routes. |
| `src/lib/` (other files) | Shared helpers: errors, IDs, dates, formatters. |
| `src/components/ui/` | Shared UI components, used by public pages and admin. |
| `src/components/admin/` | Admin-only components. |
| `tests/e2e/` | Playwright and axe tests. |
| `tests/db/` | Tests that need a real database. |
| `tests/support/` | Shared test helpers: the test-database guard, fakes, factories. |

- Unit tests sit next to their source as `*.test.ts`. (test: Vitest finds them) Test layers,
  mocks and test data: [TESTING.md](TESTING.md).
- File names are kebab-case: `show-card.tsx`, `date-range.ts`. Components export PascalCase
  names. (build: `eslint-plugin-check-file` for file names; review: R3 for the exports)
- Import with the `@/` alias, not long relative paths (more than one `../`).
  (build: ESLint `no-restricted-imports`)
- App code (pages, components, Server Actions, routes) never imports anything from Prisma: not
  the client, not the generated types, not the error classes. It calls the data layer instead.
  Only `src/lib/data/` does, together with `src/lib/db.ts`, the client factory the data layer
  uses. (build: ESLint `no-restricted-imports`)
- Seeds, `tests/db/` and scripts are not app code and may use Prisma directly. (build: the
  Prisma import rule applies to `src/` only)

## 2. Server components, Server Actions and API routes

| Need | Use |
|---|---|
| Show data on a page | A server component that calls the data layer. Never `fetch` our own API. |
| Change data from the admin | A Server Action, through `defineAction` (section 4). |
| Data for another program (scripts, a future public API, LLM tools) | An API route under `/api/v1/`, through `defineRoute` (section 4). |
| Operations (the health check) | An unversioned route under `/api/`, for example `/api/health`. |
| A public page's own small browser read (search suggestions, the Edit link's role check) | An unversioned route under `/api/`, for example `/api/search/suggest`. It never answers 401: behind staging's password a 401 makes the browser ask again. |

- Components are server components by default. Add `"use client"` only to the small leaf that
  needs state, effects or browser APIs. (review: R3)
- Never pass a whole database row to a client component. Pass only the fields it shows. (review: R3)
- The admin has no JSON API of its own. Its forms call Server Actions. (review: R3)

### API versioning

- Every API route for other programs lives under `/api/v1/`. (review: R6)
- Inside a version, make only additive changes: new routes, new optional fields. (review: R6)
- A breaking change (a removed or renamed field, a new meaning) goes to `/api/v2/`. Keep `v1`
  working until nothing calls it. (review: R6)
- Operations routes have no version. Their response shape is a contract with the deploy, and
  the e2e tests check it. (test)

## 3. Input validation and errors

### Validation

- Validate all input with Zod at the edge: route params, query strings, request bodies, form
  data and Server Action arguments. Code behind the edge receives typed, valid values. (review: R4)
- Put a schema that a form and an action share in `src/lib/validation/`. (review: R4)
- Parse database IDs with `parseId` or `idSchema` from `src/lib/ids.ts`. Never call `Number()`
  or `parseInt()` on an ID by hand. (review: R4)
- A bad ID in a URL path is a 404 (`not_found`). A bad ID in a body or form is a 400
  (`invalid_input`). (review: R4)

### One error shape

Every API route and Server Action reports errors with the same shape, from `src/lib/errors.ts`:

```json
{ "error": { "code": "not_found", "message": "Not found.", "fields": { "title": ["Enter a title."] } } }
```

| `code` | HTTP status | When |
|---|---|---|
| `invalid_input` | 400 | The input failed validation. `fields` lists the problems per field. |
| `unauthorized` | 401 | The user is not signed in. |
| `forbidden` | 403 | The user's role does not allow the action. |
| `not_found` | 404 | The record does not exist or is not public. |
| `conflict` | 409 | A unique value is taken, or the record changed since the form loaded. |
| `rate_limited` | 429 | Too many sign-in attempts or wrong token checks from one client. |
| `internal` | 500 | Anything else. |

- Throw `AppError(code, message?)` for an expected failure. Its message is fixed, safe text.
  (test: `src/lib/errors.test.ts` for the shape; review: R5)
- The data layer maps Prisma errors to `AppError` codes: a unique-constraint error becomes
  `conflict`, a missing record becomes `not_found`. `src/lib/errors.ts` never knows about
  Prisma, and no code outside the data layer sees a Prisma error. (build: the Prisma import
  rule in section 1; review: R5 for the mapping)
- **Edit conflicts.** `conflict` for "the record changed since the form loaded" has one
  mechanism: the version number `rev` of each editable record. The form sends the `rev` it
  loaded with each update. The shared save writes only if every `rev` still matches
  (`findConflicts` in `write-edits.ts`). Otherwise it writes nothing and returns both versions,
  and the form says the record changed since it was opened (section 12). (test:
  `tests/db/admin-save.test.ts`, `tests/db/agent-changes.test.ts`)
- Never send `error.message`, a Prisma error, SQL or a stack trace to the client. `toErrorBody`
  logs unknown errors on the server and returns only "Something went wrong." (test)
- The health check is the one exception: it keeps the shape the deploy reads. (test)

## 4. Shared patterns

These come from the old app's lessons. There, the same code was copied into dozens of routes,
forms and list pages, and each copy drifted.

- **`defineAction` (Server Actions)**, in `src/lib/actions.ts`. It takes a Zod schema, the
  required roles and the data-layer call. It checks the role, validates, runs the call and
  returns `{ ok: true, data }` or `{ ok: false, error }` in the shape from section 3. The edit
  conflict check is in the shared save, not here. Every admin mutation goes through it. (test:
  `src/lib/actions.test.ts`; review: R5)
- **Place roll-up (HSA-185).** A show is attached to the most specific place known (data-model
  item 36), nearly always a venue. Every count or list of a place's shows, on admin and public
  pages and in filters, includes the places inside it at any depth (venue → city → region →
  country), so a city lists the shows at its venues. Use the place module (catalogue: *Place
  tree*): `placeCounts` for the counts, `insideOf` for the places inside; never recursive SQL and
  never `_count.shows` on a place alone. Where it helps, also show the shows attached directly.
  (test: `src/lib/places/tree.test.ts`; `tests/db/agreement.test.ts`)
- **`defineRoute` (API routes)** — built in `src/lib/api.ts` (HSA-33), except Zod parsing of input, which the first route with input adds. The same
  steps for route handlers: parse params, query and body with Zod, check the role, set
  `Cache-Control`, map errors with `toErrorBody`. (review: R5)
### Domain helpers

- **Partial dates** (`src/lib/partial-date.ts`): a date may have a year only, a year and month,
  or a full date. One type, one Zod schema and one formatter for display. Never fill a missing
  month or day with 1 in a stored or displayed date. `parseDateText` reads one typed date box
  (`1980-02-04`, `1980-02`, `1980`, or a range `1980-02-04 to 1980-02-06`, also `to 06`); the end
  of a range must start after the whole start is over (`endFollowsStart` of the range rule, the
  test save rule 25 holds for every record). Whether a date can be at all is
  `partialDateProblem` of `src/lib/dates/validity.ts`, the test save rule 26 holds. `dateTextOf` writes a
  stored date and end back into the box. (test: `src/lib/partial-date.test.ts`, `src/lib/dates/validity.test.ts`; review: R7)
- **Show order** (HSA-270, HSA-291). One order for every show, in code
  (`src/lib/data/order/show-order.ts`). No database view holds it and no ordinal exists. A Prisma
  read sorts with `orderedShowIds()`. Rows in memory sort with `compareShows`. Anything that needs
  the place of a show (a list from raw SQL, previous and next, first and last, a gap) asks
  `showIndex()`: one query for every visible show, in order, kept for the request. A raw query
  returns its shows, and `showIndex().sort` puts them in order. The order:
  - A show with no year comes first. A year-only show sorts before the dated shows of its year.
    A month-only show sorts before the dated shows of its month.
  - On one date (or one partial date): the scheduled time, whatever its certainty, a show with a
    time first; 24:00 is the last time of its own date. Then the order on the date
    (`orderOnDate`), a show with one first. Then the ID. The label is not in the order: a label
    gives its show a default time, marked "possible" (Afternoon 14:00, Early 20:00, Late 22:00,
    Midnight 24:00; `defaultMinutes` in `src/lib/data/shows/show-times.ts`).
  - Two shows on one full date with the same time, or with no time, each need an order on the
    date, and the orders differ. `findOrderTies` (`show-times.ts`) is the one check: `writeEdits`
    refuses such a save, and the legacy import fails on one. (test: `tests/db/show-times.test.ts`)
  - A page shows a time only when it is confirmed, else the label: `timeText` of the wording
    module. (test: `src/lib/data/wording/times.test.ts`)
  - The place in the index is internal: never shown, never stored. It changes when a show is added.
  (build: the lint rule; test: `tests/db/show-order.test.ts`, `tests/db/agreement.test.ts`)
- **Partial-date ranges** (HSA-270). A partial date covers a span: "1978" is all of 1978. A show
  is in a period (a year page, a period address, the show list's date filter) when its whole
  known date lies inside it (`liesWithin`). A band member covers a show when some of the show's
  span may fall inside the membership's dates (`mayOverlap`); an open end runs on. Both use
  `src/lib/order/date-range.ts`. (test: `src/lib/order/date-range.test.ts`)
- **Name sort** (HSA-270). Every list of names sorts with `compareNames` or `sortByName`
  (`src/lib/order/names.ts`): a leading article ("The", "A", "An") and leading punctuation are
  ignored. Raw SQL that must sort names before a limit uses `nameSortSql`. Prisma never sorts by a
  name. (build: the lint rule; test: `src/lib/order/names.test.ts`)
- **Slugs.** Only `slugFor` of the addresses module makes a slug (catalogue: *Address*). Public
  pages never compute a slug; they read the stored one. A changed slug keeps the old address,
  which answers with one 301. (test: `tests/db/slugs.test.ts`, `tests/db/addresses.test.ts`;
  review: R1 for a slug made elsewhere)
- **Three-state booleans:** many flags are `true`, `false` or `null`, and `null` means "not
  known". Store them as nullable columns with no default. Validate with
  `z.boolean().nullable()`. Edit them with a three-option control (Yes, No, Not known), never a
  checkbox. Never coerce `null`: no `?? false`, `!!value` or `Boolean(value)` on these fields.
  (review: R7)

## 5. No page caching

The old app showed stale pages after admin edits. The cause was never fully pinned down: a
proxy cache, missing revalidation calls, or both.

- **No page is cached.** Every page reads the database on each request, inside its speed budget
  (the CI speed check). An edit shows at once on every page it touches. A data read is never
  wrapped in `"use cache"`. A slow query is fixed, never cached. (review: R1)
- **Within one request** a whole-archive pass (the show index, the place tree, the play index)
  is read once and reused, through React `cache`. That lasts one request, so it cannot be
  stale. (speed check: the query count of each page load; review: R9)
- **No database content in the build.** The build runs in CI against an empty database, so
  content baked into the build would be wrong. A page that shows database content calls
  `await connection()` (or reads request data) before it reads. (build: CI runs
  `npm run build` with a database address that fails on any connection, so a page that reads
  the database at build time breaks the build)
- The proxy in front of the app (nginx) does not cache pages or API responses. It may cache
  `/_next/static/`, whose file names change with every build. (review: R11, on a change to the
  deploy config)
- API routes set `Cache-Control` themselves: `no-store` unless a route documents otherwise.
  (`defineRoute` sets `no-store`; review: R5)

## 6. Database and migrations

- Change the schema only with Prisma Migrate: `npm run db:migrate` locally, `npm run db:deploy`
  on staging and prod. Never `prisma db push` outside a laptop experiment. (review: R8; CI
  applies the migrations from scratch)
"Cutover" is the day the new app takes live traffic from the old app. Two phases follow from it.

- **Before cutover** there is no live traffic, so a change may be done in one step. (review: R8)
- **After cutover** every change is additive, in two steps (expand, then contract). First
  deploy: add the new column or table, and write to both old and new. A later deploy: remove
  the old one. Old and new code run side by side during the zero-downtime switch. (review: R8)
- **Renames.** Before cutover, a plain `RENAME` in the migration is allowed. After cutover, a
  rename follows expand/contract: add the new column, deploy code that writes both, backfill,
  then drop the old column in a later deploy. A plain `RENAME` after cutover needs a planned
  maintenance window that the owner approves. Never drop and add in one migration, which loses
  the data. (review: R8)
- **Backfills.** Before cutover, a backfill may sit in the migration. After cutover: (1) a
  migration adds the column; (2) a deploy ships code that writes old and new values; (3) a
  separate script backfills existing rows in batches; (4) a later deploy drops the old column.
  (review: R8)
- Never edit a migration that is already on `main`. Add a new one. (review: R8)
- Test data is invented. Never put bulk production data in a migration, seed or test (an old ID
  or a name in a comment or test is fine when the work needs it). The data import (the one-time copy of the old
  database) is a script, not a schema migration. It reads production data at run time and
  never stores it in the repository. (review: R8)

## 7. Components, mobile and accessibility

- A file in `src/` has at most 300 lines and a function at most 120, not counting blank lines
  and comments. Split a bigger one into smaller components or helpers. Tests are exempt.
  (build: ESLint `max-lines`, `max-lines-per-function`)
- One component, one job. A page composes sections; a section composes shared UI. (review: R3)
- Design every page at phone width first, then widen it. (test: the e2e tests at phone width;
  review: R9)
- Every page meets WCAG 2.2 AA: keyboard use, visible focus, labels on every form field,
  errors in text, contrast, tap targets of at least 24 by 24 CSS pixels, and nothing shown by
  color alone. (test: axe in the e2e tests; review: R9 for the rest)
  One exception: on screen, color alone marks a song that someone other than Hunter sang
  ("Colour alone marks another singer, with '(sung by …)' for screen readers, and the
  Performance notes name the singers", user, 2026-12-05). (test: `tests/e2e/public-show.spec.ts`)
- Colors and fonts come only from the tokens in `src/app/globals.css`. Each band theme has bg,
  bar, bar2, border, ink and sing; text colors reach 4.5:1, bars and borders 3:1. The
  self-hosted serif (`font-display`) is for headings only: dates, venue lines, page and section
  headings. Content stays in the sans. (test: `src/app/band-colors.test.ts`,
  `tests/e2e/public-theme.spec.ts`)
- Every new page gets e2e tests for load, axe and no sideways scroll at phone, tablet and
  desktop widths, like the home page. A public page also runs `checkPage(page, path)`
  (`tests/support/public-page.ts`): axe and no sideways scroll at 1440 px and 390 px. (test)
- Public pages compose the shared parts in `src/components/ui/` and draw no copy of them: `Card`,
  `Pill` and `PillList`, `BandHero` (the band-tinted page top), `Breadcrumbs`, `DataTable` (one
  block a row under 640 px, an empty cell hidden there; a row's optional `detail` is a full-width line under it), `SectionHeading`, and `TITLE_LINK` in `styles.ts` for a record's
  title as a link (`titleLinkIn` gives it in the singer colour or the body grey). (test: `src/components/ui/shared-parts.test.tsx`; the copy detector)
  `TITLE_LINK` and `DataTable` need a browser (axe) check on the first page that uses them: jsdom
  cannot check link contrast or the stacked layout.
- `public/images/title-wide.png` and `hunter-1980s.png` are for the homepage ticket. Nothing uses
  them yet.

## 8. Performance budgets

Targets for public pages, measured on a phone profile. A page that misses one needs a reason in
its pull request. The database budgets of a page (queries and time) are in the CI speed check
(*Guardrails* above).

- Core Web Vitals "good" at the 75th percentile: LCP ≤ 2.5 s, INP ≤ 200 ms, CLS ≤ 0.1.
  (unchecked: no automated measure yet)
- Server response for a page ≤ 200 ms on the droplet. (unchecked: no automated measure yet)
- A page makes a fixed number of database queries, not one per row (no "N+1" queries).
  (speed check: the query count of each page load; review: R9)
- A list longer than 200 rows paginates or loads in parts. (review: R9)
- Client JavaScript only where it is needed (section 2). (review: R3)

## 9. Checks before a pull request

Run these. All must pass.

```bash
npm run build      # type check, lint (no warnings allowed), copy detector, production build
npm test           # unit, component, then database tests (needs the test database)
npm run test:e2e   # when pages change
```

`npm run test:unit`, `npm run test:component` and `npm run test:db` run each part alone. Which tests a change needs:
[TESTING.md](TESTING.md).

The pull request description has the `Shared modules used or created:` line (*Guardrails*
above).

**Agent runs** (the Claude agent workflow, user 2026-12-01) run the build, `npm test` and only
the browser specs their change adds or touches (`npx playwright test <files>`), in the
foreground. CI runs the full browser suite on every pull request; a failure there is fixed on the
same pull request (an `@claude` comment or a rework run).

## 10. Sign-in, roles and security headers

- **One way to read the user.** `getCurrentUser()` (`src/lib/current-user.ts`) returns the
  signed-in user, with the role, from a session or an agent access token. Never call `auth()`
  or read the session cookie anywhere else. (review: R11)
- **Every admin page, action and route checks a role.** A page calls `AdminShell` (it checks
  `ADMIN`). An action uses `defineAction` with `roles`. A route uses `defineRoute` with `roles`.
  (test: `src/app/admin/admin-pages.test.ts`, `tests/e2e/admin-auth.spec.ts`; review: R11)
- **Sign in before any data read.** An admin page calls `requireAdminPage()` before it reads
  data, and before it awaits anything that reads data. `AdminShell` checks the role too, but it
  renders after the page has loaded its data, so it is too late to protect the read. The
  page's inner component starts with `await requireAdminPage();`. (test:
  `src/app/admin/admin-pages.test.ts` renders every `page.tsx` under `src/app/admin/`, found from
  the files, signed out. It expects a redirect to sign in and no call to the Prisma client. The
  one public page, `sign-in`, is named in the test; e2e tests also cover signed-out requests)
- **Sign-up is closed.** Only an email that has a `users` row signs in. Add users in the admin
  or with `npm run db:create-admin`. Auth.js never writes a user (`createClosedAdapter`). (test)
- **Agent tokens.** Only the SHA-256 hash is stored. Only a user with the `AGENT` role has a
  token. A token never acts as `ADMIN` and never opens an admin page. (test)
- **Rate limits** use `src/lib/rate-limit.ts`: sign-in requests and wrong token checks. They
  report `rate_limited` (429). (test)
- **Security headers** come from `next.config.ts` for every route. A strict `script-src` with a
  per-request nonce is not set yet. (test: e2e)
- **No secrets in the repository.** Settings such as `AUTH_SECRET` come from the environment.
  `AUTH_GOOGLE_ISSUER` is for tests only: never set it on staging or prod. (review: R11)

## 11. Agent edits (the MCP server)

An agent writes content only through the app's MCP server at `POST /api/v1/mcp`
(data-model items 16, 19, 40, 42, 87, 89). It never writes to the database directly.

- **Sign-in.** The route accepts only an agent access token (role `AGENT`, `via: "token"`).
  A session never opens it. (test: e2e)
- **Import rules come from the server.** The rules are policy, so the text is not in this
  repository. It lives in one private guide page (slug `agent-import-rules`, entity not public).
  The server `instructions` (`MCP_INSTRUCTIONS`, `src/lib/import-rules.ts`) tell a new client to
  call `get_import_rules`, which reads the page on every call and returns the body and `rev`.
  Edit it with an agent `update` on `GuidePage`. `seedImportRulesPage` makes the page with a
  placeholder when it is missing (`npm run db:seed -- --import-rules-only`). Every public read of a
  guide page goes through `getPublicGuidePage` (`src/lib/data/guide-pages.ts`), which leaves out
  private pages, so `/guides/agent-import-rules` is a 404. The page
  refuses an agent edit of `isPublic` or `slug`, and a delete. An agent also cannot create a
  guide page with that slug or rename a page to it. A change to it is always private.
  (test: `tests/db/import-rules.test.ts`, `tests/e2e/agent-mcp.spec.ts`)
- **Import rules admin page.** `/admin/import-rules` shows the page body as formatted text, with
  its `rev`, its last change time and a link to the change that made the last edit. It reads
  through `getImportRulesForAdmin` (`src/lib/data/guide-pages.ts`), which ignores the public
  mark, after `requireAdminPage()`. `MarkdownBody` (`src/components/ui/markdown-body.tsx`)
  renders the markdown in a server component. It never parses raw HTML, and links and images
  show as text. The page is read-only. (test: `tests/e2e/agent-mcp.spec.ts`)
- **Twelve tools.** `preview_changes`, `preview_action`, `preview_undo` and `apply_changes` write (`preview_undo` only previews; `apply_changes` applies it). `get_record`, `search_records`,
  `find_work`, `find_source`, `list_changes`, `get_import_rules`, `get_lyrics` and `lyric_uses` read. `get_lyrics` reads a
  work's whole lyric state and `lyric_uses` the rows that use one lyric record, through the lyrics read module (catalogue:
  *Lyrics read*; test: `tests/db/mcp-lyrics.test.ts`). The server instructions add a lyric-grooming paragraph: read with
  `get_lyrics`, then preview and apply; a word change is a variant from its first show; a rendition is only for what
  cannot be a variant. `find_work` and `find_source` are
  `search_records` for one type, with a title or key: the same one, several or none answer, through `findRecord` (`src/lib/data/records.ts`) and
  the search module's name rule, so a title that two works share shows the writers. `list_changes` gives one line for each change, newest first,
  with the change ID that `preview_undo` takes: `state` `applied` (applied and undone changes: `recentChanges`) or `pending` (the open previews:
  `pendingChanges`; `src/lib/data/changes/recent.ts`, words in `src/lib/changes/line-text.ts`). The tools add no rule of their own.
  (test: `tests/db/mcp-find-and-list.test.ts`, `tests/e2e/agent-mcp.spec.ts`) `search_records` finds a record before the agent cites or edits it
  (item 42). It matches names, titles, other names, match spellings and external IDs by part of the text. It matches `key`, Zotero key and `legacyId` by the whole text, ignoring case.
  Each hit has `matchedBy`. The result has `found`: `one`, `several` or `none`. For `several` and
  `none`, the result and the tool description tell the agent to stop and ask the user.
  (test: `tests/db/search-records.test.ts`) `get_record` on a show adds its sets and segments in
  order (each with its own fields by column name; a segment's as stored, with `legacyId`,
  HSA-348), its bill, and the lineup entries (with their instruments), vocal entries and mentions of
  the show, each set and each segment, and each segment's `portion` (in order), `variants` (the
  ticks) and `renditions` (HSA-368). Each has its `id` and `rev`, with names next to the IDs.
  They come from the show editor's read (`showPartsForAgent` in
  `src/lib/data/shows/agent-parts.ts`, on `getShowEditData`), never from a second query. Private
  records are included, as in every MCP read. (test: `tests/db/mcp-show-parts.test.ts`) One general edit tool covers every content table; add a task-specific tool only when a
  job proves clumsy. (review: R12)
- **Which tables.** `src/lib/content-access.ts` decides. The agent never writes users, roles,
  tokens, sessions, changesets, the `entities` table, backlinks or addresses. It may create a
  value in an editable list (items 91, 116) with `op: "create"`, and a ref in the same call may
  use it. It never updates or deletes a list value: the refusal says "Ask the user to change
  list values in the admin". A fixed list (an enum) is not a table and is never written. It
  never merges. (test: `tests/db/agent-changes.test.ts`, `src/lib/content-access.test.ts`)
- **Edit ops.** An edit is `create`, `update` or `delete`. A delete is
  `{ op: "delete", type, id, rev }`. `rev` is required for a type that has a version number and
  must be left out for one that has none (for example `NoteAttachment`). It follows the same
  rules as the other ops: a stale `rev` refuses the call, a preview comes first, one call is one
  changeset. `ChangesetItem.before` keeps the full row and `after` is null. The record's
  `entities` row goes in the same transaction. Deletes run after the creates and updates of the
  call, so a call can move the attachments of a record and then delete it. A delete waits for the
  deletes of the records that point at it (`orderDeletes`), so the order given does not matter.
  A source, recording or person that is the evidence of a change is refused with "It is the
  evidence for N changes and cannot be deleted"; a call that deletes its own evidence is refused
  at preview.
  A record that still has anything attached (citations, notes, references, external IDs, or
  children such as the segments of a set) is refused with a plain message that names the count
  and the first few records. A passage that a row uses names each row on its own line, by show
  date, band and song (save rule 32). The database `ON DELETE` rules are a last guard, never the
  check. (`findAttached` in `src/lib/data/changes/attached.ts`, called by `write-edits.ts`; tests:
  `tests/db/agent-changes.test.ts`, `tests/db/save-rules.test.ts` → "rule 32")
- **Credit for one passage (item 123).** A `Credit` may have a `passageId`. Then it must also have
  a `workId`, and the passage must belong to that work. Save rule 17 (`creditPassage`, `src/lib/data/rules/work-rules.ts`)
  refuses any other case, for a create and for an update. A passage that has credits cannot move
  to another work, because the same rule then finds its credits. (test: `tests/db/credit-passage.test.ts`)
- **Zotero fields.** A source may have no Zotero link (item 108). The tools may create a
  source with `title`, `key`, `sourceKindId` and `otherNames`, and change them while it is
  unlinked. They never set `zoteroKey`, `zoteroData` or `syncedAt` (`AGENT_FORBIDDEN_FIELDS`: the
  fields the schema marks `AGENT-READ-ONLY`).
  They never change the title of a linked source. They may propose `extractedText`, which the
  archive owns (item 150; the schema marks it `PRIVATE` only), through preview and apply, up to
  `SOURCE_TEXT_MAX` characters. (test: `tests/db/agent-changes.test.ts`)
- **Private show archive.** `Show.legacyData` holds the old site's archive of a show. Only the
  legacy import writes it. The tools refuse it (`AGENT_FORBIDDEN_FIELDS`), and no public read
  selects it. (test: `src/lib/validation/content.test.ts`, `tests/db/import-legacy.test.ts`)
- **Validation is built once.** `src/lib/validation/content.ts` builds the checks for every
  content table from `src/lib/content-model.json`. The admin forms use the same checks. After a
  schema change, run `npm run db:content-model`; a unit test fails while the file is out of date.
  The checks trim names, titles, note text and a portion note (`isTrimmedText`, catalogue: *What
  the save tidies*). A check the show editor makes in the browser belongs in the shared save too,
  so an agent's write gets the same answer (HSA-344). (test; `tests/db/editor-mcp-sync.test.ts`)
- **Preview, then apply.** A preview runs the edits for real inside a transaction that it rolls
  back, saves a `PREVIEWED` changeset and returns a one-time token (30 minutes). Apply claims
  the token first, so it works once even when the apply then fails. It re-checks every `rev`
  inside the write. If a record changed, nothing is written and both versions are returned.
  (test)
- **One readout.** `src/lib/changes/readout.ts` words a set of changes, for the preview and for
  the Changes page. Change the wording there only. `src/lib/changes/preview-format.ts` adds only
  the warnings, the evidence and the apply token. The readout has the counts first, then the
  unusual lines, one line each (new people, places, works, bands, subjects and sources; every
  delete, as "Deleted · <record name>"; new list values, such as "New subject kind: brand"), then
  one heading per parent (show, work, person) with one card per record. A delete's card lists its
  key fields from `before`. The unusual lines never repeat a field that a card shows: a changed
  value and a certainty below CONFIRMED are marked in the card (`(not confirmed)`). A change of
  the heading's own record (the show under its show heading) has no title line. It never prints raw flags or system fields: it says
  who can see a record in words. It shows a field of a new record only when the value differs
  from the column default. `src/lib/changes/labels.ts` and `labelRow` write the record labels.
  Each record is a card: a title line, then its fields as a list. A changed field reads on one
  line in one of three forms: `added 20:00`, `removed (was 20:00)` or `19:00 → 20:00`. Text is
  cut at about 100 characters. Every value reads through `fieldValueText` of the labels module:
  the schema's column type decides, so a `@db.Time` column reads `20:00` and a `@db.Date`
  column reads `2026-12-05`, never an ISO date-time. A link shows the name only, never
  the ID, or `(new) Type "name"` for a record made in the same call. An ID shows only when
  there is no name: `(deleted record N)` when the record is gone, `(record N, name not found)`
  otherwise. Private text shows like any other text, because only the admin and the agent see
  the readout (a public change log, later, shows summaries only). `isPrivateText` takes the
  fields that the schema marks PRIVATE (`isPrivateField`, `src/lib/visibility/private-fields.ts`)
  and the text of a private note or guide page, and the readout puts "(private)" after their names:
  words as heard, a citation excerpt, a private note body, and the `wording` of a rendition,
  version passage or variant passage. It cuts private text at about 100 characters, like other text. A
  private note is titled by the start of its body, with "(private)" after it. A cut ends with
  one "…" character. A card says "Moved" only for a change of parent or order (`MOVE_FIELDS`
  in the readout, including `Place.parentId`). `Credit.versionId` is the credited subject, so
  a change to it reads "Changed".
  `describeItems` (`src/lib/data/changes/describe.ts`) finds the names and the parent. It caches
  each lookup per call (one key per set). The preview and the apply step run it inside a
  transaction with a 30-second limit. The apply step stores the names with each item (`label`, `detail`), so the
  Changes page runs no label queries for new changes. For a change stored before that, the page
  runs one batched lookup per record type (`src/lib/data/changes/earlier.ts`).
  (test: `src/lib/changes/readout.test.ts`, `tests/db/agent-changes.test.ts`)
- **Insert by position.** A new segment takes `before` or `after` (a segment ID or a ref)
  instead of `sortKey`. `placeSegment` makes the key between the neighbours. (test)
- **The actor decides the path and the limits** (HSA-288). `previewChanges`, `applyChanges` and
  `previewUndo` take the signed-in actor (`Actor` in `src/lib/roles.ts`: the user ID and the role,
  from the session or the agent token), never a bare user ID and never a path. `writePathOf` gives
  the path from the role: `ADMIN` writes with path `ADMIN`, `AGENT` with path `MCP`. The cap of 50
  edits (`MAX_EDITS`) binds agents only; the admin may save a show with all its parts in one save.
  The cap counts what the agent sent. A list the server built (a compound action, an expanded
  delete, a stored plan) has no length limit (`parseEdits` with `built`), so a promotion of 40 rows
  is one edit and one changeset (HSA-375).
  An agent undoes only a changeset that an agent made (`undoItems` refuses any other with "not
  made by an agent"); the admin undoes any. Undo applies no field limits: it restores exactly.
  (test: `tests/db/write-roles.test.ts`)
- **Every write path makes a changeset** (`src/lib/data/changes/`, catalogue: *The shared save*),
  linked to the user. The admin
  edit screens reuse `writeEdits` and the changeset code with path `ADMIN`. The page
  `/admin/changes` is a log, newest first, 50 to a page: one line for each change (the counts
  sentence, who made it, its evidence and the time). Opening a line shows the readout. (test:
  `tests/db/admin-save.test.ts`, `tests/db/agent-changes.test.ts`)
- **Undo** (item 130, HSA-215). `undoItems` (`src/lib/data/changes/undo-items.ts`) is the one
  function that reverses a changeset, whole, from the `before` and `after` of its items. It
  builds the inverse edits and runs them through `writeEdits`, so every write rule applies. It
  refuses when a later change that still counts touched a record, and names that change. A later
  change that was undone, with the undo that reversed it, does not count. It refuses when a
  created record now has attachments (item 45). A deleted record comes back with the same ID.
  The undo is a changeset with `undoesId`; the undone one gets `UNDONE` and `undoneAt`. Undoing
  an undo sets the first changeset back to `APPLIED`. A delete keeps the record's old addresses and
  the texts that linked to it in `detail.derived` (`derived.ts`); the undo re-points the addresses
  and rewrites those backlinks. A JSON column passes through `writeEdits` unchanged: only an object
  with the single key `ref`, on a relation field, is a ref (`tests/db/undo-restore.test.ts`). Two entry points call it: the Changes page
  (an Undo link, then `/admin/changes/[id]/undo` lists what will change, and a Confirm button
  applies it) and the MCP `preview_undo` tool (a preview with a token; `apply_changes` applies it).
  The show editor's record panel lists a record's recent changes; its Undo button runs the trial
  (`checkUndoAction`, on `dryRunUndo`), shows a refusal in place, and else opens the same confirm page.
  (test: `tests/db/undo.test.ts`, `tests/e2e/agent-mcp.spec.ts`)
- **Pending preview page.** `/admin/changes/pending/[id]` shows an open preview as cards, with
  the shared `ReadoutView` (`src/components/admin/readout-view.tsx`). `/admin/changes/pending`
  lists the open previews, newest first, each with its stored counts. The changeset keeps only
  the edits, so `getPendingPreview` (`src/lib/data/changes/pending.ts`) runs the same trial as the
  preview in a transaction that rolls back, then describes the items. It never writes. An
  expired, used or applied preview says so and is not rebuilt. A card links to its show page when
  the record sits in a show. `preview_changes` ends its text with the page address, built from
  `AUTH_URL` (`src/lib/changes/preview-link.ts`); with no `AUTH_URL` it adds no link. The proxy
  gives an unknown ID a real 404. When the stored plan no longer fits the database (a record
  changed, gone or taken), the page shows the message as a warning, not an error. An applied
  change links to the page of the Changes log that lists it. The page does not apply or discard.
  (test: `tests/db/pending-preview.test.ts`, `tests/e2e/agent-mcp.spec.ts`)
- **Page text** (item 144, HSA-246). A record's one page text lives on `Entity.pageText`, not in a
  one-to-one table: every record with an `entities` row has it, and the row already carries the
  public mark. Its backlinks live on `Backlink.fromEntityId` (exactly one of note, guide page and
  record, by a SQL check). `writeEdits` rewrites them when a create or update carries `pageText`,
  through the same `rewriteBacklinks` as a note. An undo of a delete rewrites the page texts that
  linked to the restored record (`derived.backlinkEntities`). "Mentioned in" lists a public record
  of a built kind whose page text links here (`loadMentions`, on `visibleWhere`, linked by
  `pathFor`). Every public record page shows the text at the top through `PublicText`. `getRecord`
  returns it. (test: `tests/db/page-text.test.ts`)
- **Backlinks** (item 52, HSA-220). `writeEdits` rewrites a note's or guide page's `Backlink` rows
  on every create and update, in the same transaction, so the admin save, the MCP apply and any
  later undo all write them. A delete needs no step: the rows cascade. `readLinks`
  (`src/lib/wikilinks.ts`) reads the text; the legacy import uses the same reader and
  `backlinkTargets` (`src/lib/data/backlinks.ts`). A date or a link of a type in `PREFIX_KIND`
  gives a row when one record matches. Other links give no row. An external URL gives a row with
  `url`. `rebuildBacklinks` (same file; run by `npm run db:rebuild-backlinks`) rescans every note,
  guide page and page text and rewrites its rows. It is safe to run again. Run it once after a
  change to the link types, so older text gets its rows. (test: `tests/db/backlinks.test.ts`,
  `src/lib/wikilinks.test.ts`)
- **Compound actions (HSA-311).** A delete may carry `withParts: true`: the save deletes the record with everything that hangs from it (the `PARTS` table of the compound module; a record that only points at it, such as a segment that performs a work, stays and blocks the delete, and the message names it). It counts as one edit for the agent's cap of 50. `mergeInto: <id>` on a delete merges the record into another of its kind, for the admin only: every record that points at it points at the survivor, every old address and its own path point at the survivor in one hop, and the survivor keeps its key and slug. Robert Hunter is never the record that goes (`mergeRefusal`). A merge of a public record with a private one is refused, and so is a merge of sources that would move the creators of a Zotero-linked source (`linkedMergeRefusal`). A place's names move to the survivor first, below its own names, so each show keeps its name row and the survivor keeps its latest name and its slug; an undo sets no slug and removes the path the merge made. A creator that both sources have counts once, at any position. A compound action counts as one edit for the agent's cap (`counted` in `previewChanges`). A work's display version is cleared when the same call deletes its versions, and an undo sets it back. An undo sets back `Entity.createdAt`. `previewChanges` expands both before it checks anything (`expandEdits`), so the stored plan, the preview and the apply hold one list and one undo reverses it. A linked source's creators go with the source when the same call deletes it, and come back when an undo restores it; a creator alone is still refused (rule 22). The MCP tool `preview_action` builds `delete_with_parts`, `move_segments`, `split_set`, `join_sets`, `relabel_passages` (the labels code proposes for a work's passages, `relabelEdits`, HSA-370; refused when nothing would change or the work has no version shown by default) and `promote_variants` (a new version from variants of one version, with the rows that move to it, `promoteVariantsEdits`, HSA-375; the tool shows the plan above the preview, and with no choices every partial row stays) and `rendition_to_variant` (a rendition made a new variant, or an existing one of the row's words version, ticked on its row, with its citations, notes and mentions moved and the rendition deleted, `renditionToVariantEdits`, HSA-374; the lyric page's form calls the same builder). A merge repoints a detail row with no version number (a note attachment, an instrument) in the save itself, as an item of the change, or deletes it when the survivor has the same row. Merging two shows whose sets share a position is refused by rule 9: the curator orders the sets first. (test: `tests/db/compound-actions.test.ts`, `tests/db/compound-moves.test.ts`)
- **No refresh after an apply.** No page is cached (section 5), so an apply shows on every page
  at once and calls nothing after it. (review: R1)

## 12. Admin edit forms and the shared save

Every admin edit screen saves through one path, so an admin edit and an agent edit are the same
kind of change (data-model items 19, 42, 87, 102, 109).

- **One server function.** `saveAdminChanges` (`src/lib/data/changes/admin-save.ts`) takes
  `{ edits, evidence, isPublic?, draft? }`; a good save clears the named draft. The edits have the shape of the MCP tool: `{ op, type, id?,
  rev?, ref?, before?, after?, fields }`. It checks the role `ADMIN`, then runs the same
  `previewChanges` and `applyChanges` as the MCP server, in one step, with path `ADMIN`. One save
  is one changeset. It has no write logic of its own. (test: `tests/db/admin-save.test.ts`)
  A page that calls a compound builder of the MCP `preview_action` saves through
  `saveBuiltEdits`: the builder's refusal is a `blocked` result, one message for each line
  (a rendition made a variant, HSA-374; a promotion, HSA-376). (test: `tests/db/editor-mcp-sync.test.ts`)
- **One Server Action.** `saveAdminChangesAction` (`src/app/admin/save-action.ts`) wraps it with
  `defineAction`. A form calls this action, never its own. (review: R5)
- **Result.** `{ status: "saved" }`, `{ status: "conflict" }` (a record changed: both versions,
  nothing written) or `{ status: "blocked" }` (for example a missing list value). Both refusals
  carry plain `messages`. A bad edit or a wrong role comes back in the error shape of section 3.
  A form never shows a database error. (test)
- **Form pattern.**
  1. The page reads the record with its `rev` and passes `rev` to the form as a prop.
  2. The form keeps its draft in React state. It sends the `rev` it was given with each update.
  3. The form calls `useAdminSave(saveAdminChangesAction)`
     (`src/components/admin/use-admin-save.ts`). The hook gives `pending`, `messages`,
     `conflicts` and `save`. Disable Save and show "Saving…" while `pending` is true. Show
     `messages` in a `role="alert"` region. Show both versions of a conflict. Keep the draft
     after an error.
  4. After a save the hook refreshes the page. The new `rev` arrives as a prop. The form closes
     when its `rev` changes (see `record-editor/editor-form.tsx`).
  5. Count text fields that have a limit, for example "12 of 300 characters".

  (test: the editor specs, such as `tests/e2e/admin-work-editor.spec.ts`; review: R5 for a form
  that saves another way)
- **Evidence picker.** `EvidencePicker` (`src/components/admin/evidence-picker.tsx`) is part of
  every edit form. A save always names its evidence once. "My own knowledge" is the default.
  `recentEvidence(userId)` gives the five latest choices of the user, one click each. The
  picker also takes a source, recording or contributor by ID, with a page or time. `evidenceOf`
  (`src/lib/evidence-choice.ts`) turns the choice into the `evidence` of the save. (unchecked:
  no kept test of the picker)
- **The public mark** keeps the changeset default (`defaultPublicMark`). A form does not set it
  yet. (unchecked: no kept test)
- **Remove, clear and delete are icon buttons (HSA-364; user, 2026-12-05).** One component,
  `IconAction` (`src/components/admin/ui/icon-action.tsx`), draws them all. Never a text link or
  a text button for these actions.
  - An action that takes something off a line is a **×** (`icon="remove"`): a singer, an act
    from the bill, a lineup entry, a citation, a note, a row of a list, "Clear place" and the
    like, "Clear the ticks".
  - An action that deletes a record is a **trash icon** (`icon="delete"`): a recording, a
    version, a variant, a passage, a value of an editable list, a user.
  - The full words are the button's accessible name and its tooltip ("Remove Jerry Garcia
    from the vocals"). The browser tests find the button by those words.
  - The target is 28 px. At 1280 px and wider the button is muted at rest and at full strength
    on hover, on focus or while its line (`group/row`) is hovered, like the row controls. Under
    1280 px it is at full strength always (`ICON_ACTION_CLASS` in `styles.ts`).
  - Not covered: a link that goes somewhere ("Find place", "Open the public page"), a menu item
    ("Delete this show…"), the confirm step of a delete ("Delete the set", "Confirm delete"),
    and the bulk "Delete" in the bar of ticked rows. A setlist row's own delete is a row
    control (×, `row-controls.tsx`), with its Undo strip.

  (test: the admin browser specs find each button by its words, and axe runs on each admin
  screen; review: R9 for a text "Remove …" or "Clear …" button)
- **Editable lists** (`/admin/lists`, `/admin/lists/[list]`, HSA-165). One generic page, driven by
  `LIST_CONFIGS` in `src/lib/lists/config.ts`: the model, the labels and the fields of each list.
  A new list is one new entry. A unit test fails for a list model with no entry and not named in
  `NO_PAGE_LISTS`. `src/lib/lists/edits.ts` builds the edits (add, update, delete, move) and
  `src/lib/data/lists.ts` reads the values with how many records use each. Every change is one
  `saveAdminChanges` call with the evidence picked once on the page. A move swaps the `position`
  of two neighbours. A value in use shows "In use by N records" and no delete control; the delete
  is also refused by the data layer. A field that code reads (`ReferenceKind.ruleKey`) is
  read-only. Only the ADMIN path may update or delete a list value: `parseEdits` and
  `writeRefusal` take the path, and the MCP tools keep refusing it (section 11). Fixed lists
  (enums) have no page. (test: `src/lib/lists/*.test.ts`, `tests/db/admin-lists.test.ts`)
- **Admin pages and navigation** (HSA-178). `src/lib/admin-nav.ts` lists every admin page once;
  each page belongs to one job of the rail (Home, Shows, Catalogue, Changes, Settings), and the
  rail, the breadcrumb, the admin home and the job pages all read it, so a new page is one new
  entry (test: `src/lib/admin-nav.test.ts`). The frame is a layout (HSA-434):
  `src/app/admin/(frame)/layout.tsx` draws the rail, a header of 40 px and the sign-in check, and
  stays while the user moves between pages. Every admin page lives in the `(frame)` group;
  `sign-in` stays outside it. A page calls `AdminShell`, which fills the header line (the title,
  and "Public page ↗" from `publicHref`) and draws the panes (`list`, the record, `side`). The
  loading state is `(frame)/loading.tsx`, inside the record pane. Every pane is `Pane`
  (`src/components/admin/pane.tsx`): it has a name and a tab stop. **Slot for a list pane:** a
  job-level layout, for example `(frame)/works/layout.tsx`, draws the list pane and gets the record
  as its `children`, so the list keeps its search and scroll while the record changes. From 900
  px the window does not scroll; each pane does (test: `tests/e2e/admin-frame.spec.ts`). `SaveBar` is the shared fixed
  save bar; no editor uses it yet. The home page shows the five latest changes. Every admin page, old and new, has this shape: the default
  export is a `Suspense` around an inner component, and the inner component starts with
  `await requireAdminPage();` before it awaits anything that reads data (section 10). The users
  and tokens pages follow it too. Each page has a signed-out e2e test that checks the raw
  response holds no record data. (unchecked: no kept test)
- **Changes job** (HSA-438). Four tabs share one list pane: Previews (`changes/pending`), Drafts
  (`changes/drafts`), Rules (`/admin/rules`) and Log (`/admin/changes`; `?change=<id>` opens one
  change, and `changeHref` in `src/lib/record-links.ts` builds every link to it). The rail badge
  is `adminCounts` (`src/lib/data/admin-counts/`): the open previews plus the admin's own kept
  drafts, one query each. The admin home will read the same function. Rule breaks are not in the
  badge. The rule check runs only when the admin presses "Check the rules now"
  (`rules/actions.ts`); no page load runs it. Undo in the log opens the shared `Modal`. (test:
  `tests/db/admin-counts.test.ts`; `tests/e2e/admin-changes-tabs.spec.ts`)
- **Catalogue lists** (works, people, bands, places, sources). Each starts with its "+ New …"
  button (HSA-401; catalogue row *New record from a list page*). One generic page,
  `src/app/admin/(frame)/[kind]/page.tsx`, driven by `src/lib/entity-lists.ts` and
  `src/lib/data/entity-lists.ts` (unchecked: no kept test): a search box, a sort and 50 rows to a page. Name sorts ignore
  leading punctuation and a leading "The", "A" and "An" (`compareNames` in `src/lib/order/names.ts`; the sort runs in code on the
  matching names, because no column holds the folded form; section 4, *Name sort*). Each row links to a read-only record
  page, `src/app/admin/(frame)/[kind]/[id]/page.tsx`, which may show private fields. The shows list has
  its own page because it sorts by date, and links the public page when the show has one.
  `src/proxy.ts` gives an unknown record ID a real 404.
- **The work editor** (`/admin/works/[id]`, HSA-312). A skeleton of plain forms: the page
  reads the work once through `getWorkEditData` (`src/lib/data/works/edit.ts`: a fixed number of
  queries) and `WorkEditor` (`src/components/admin/work-editor/`) holds one draft.
  `buildWorkEdits` (`src/lib/works/work-edits.ts`, pure) compares the draft with the stored work and
  returns the edits of the shared save: the fields that changed, and a create, update or delete
  for each credit, default singer, note, citation, outside ID and reference, and each "Appears on"
  row (HSA-409: a `SourceWork` row, the same row as a source's Contents; catalogue: *Work on a
  source*). The draft is kept on
  the server, and a draft of more than one edit saves through the review step (*Server drafts and
  the review step* below). The page text and the public mark live on the record's
  `entities` row: the save writes them as the virtual fields `pageText` and `isPublic` of any
  shared record, and the readers `readRow` and `editableFields` report them. A form names the
  public mark only through `publicMarkOf` and `publicMarkField` of the visibility module. Suites
  are shelved: the editor shows a suite's parts in the official order, read-only. (test:
  `src/lib/works/work-edits.test.ts`, `tests/db/work-editor.test.ts`,
  `tests/e2e/admin-work-editor.spec.ts`)
- **The person and band editors** (`/admin/people/[id]`, `/admin/bands/[id]`, HSA-313).
  The same skeleton as the work editor, on the same address pattern: `getPersonEditData`
  (`src/lib/data/people/edit.ts`) and `getBandEditData` (`src/lib/data/bands/edit.ts`) read the
  record once; `buildPersonEdits` (`src/lib/people/person-edits.ts`) and `buildBandEdits`
  (`src/lib/bands/band-edits.ts`, pure) build the edits of the shared save. A person has names, key,
  other names, a private email and default instruments (`PersonInstrument`). A band has its name,
  display name, the Hunter-band flag and its members: a lineup entry at band level with a person,
  dates, a membership certainty (editable), who sings and instruments. A removed member goes with
  its instruments. The band's members show in the order stored: no shared member order exists yet.
  The band editor (HSA-247) also has: a person made in a member row (the shared "new person"
  control, created in the same save); the person's default instruments in grey while the member
  has none of its own; a citation on each saved member (a member is its own record, so a removed
  member goes with its citations and instruments); "Who was in the band over time" (the strip by
  month for a band of 36 months or less, else by year, and the checks: shows outside every
  member's dates, with links, and members with no dates), all made once from the saved members
  by `bandChecks`; the review line "This change gives n shows of the band another lineup"
  (`showsTouched`); and the shows of the band by year. A band is no longer a default singer, so
  the editor lists no such works. The person editor links each of its bands to the band editor.
  The shared save refuses to change Robert Hunter's key and to give his key to another person
  (`checkHunterKey` in `write-edits.ts`, with `isHunterKey`); the refusal holds for the agent and
  for undo too. The forms are the work editor's: the frame (`EditorForm`), the controls, the shared
  panel (`PanelSections`) and its read-only facts are in `src/components/admin/record-editor/`; the
  panel's edits are `panelEdits` and `panelValues` (`src/lib/records/panel-edits.ts`), its read is
  `readPanel` (`src/lib/data/records/panel.ts`), and `instrumentEdits`
  (`src/lib/records/instrument-edits.ts`) builds the instrument rows. One record type's editor
  never imports another's. (test: `src/lib/people/person-edits.test.ts`,
  `src/lib/bands/band-edits.test.ts`, `tests/db/person-band-editors.test.ts`,
  `tests/e2e/admin-person-band-editors.spec.ts`)
- **The place and source editors** (`/admin/places/[id]`, `/admin/sources/[id]`, HSA-314).
  The same skeleton and address pattern. `getPlaceEditData` (`src/lib/data/places/edit.ts`) and
  `getSourceEditData` (`src/lib/data/sources/edit.ts`) read the record once; `buildPlaceEdits`
  (`src/lib/places/place-edits.ts`) and `buildSourceEdits` (`src/lib/sources/source-edits.ts`, pure) build
  the edits of the shared save. A place has its kind, the place it sits inside (a picker) and its names in
  order: a rename and a removal use the name's own `rev`, a new name goes after the latest, and a name
  stays while it is in use (the card says why). A name is in use when a show uses it, when it
  holds an outside ID, or when another record mentions it. A removal is one delete
  with `withParts`, so the name's notes and citations go with it, and the shared save refuses it
  while any of those is left (`placeNameInUseRefusal`, `src/lib/data/compound/place-name-uses.ts`,
  run by `expandEdits` as rule 36 is for a show). A reorder is the new `position`
  of each name from `uniquePositions`, moved with `moveItem` (↑ ↓). **Which shows use a name is one
  rule** (`nameUse` in `src/lib/places/name-use.ts`, read through `src/lib/data/places/`): a show
  with no name of its own counts under the latest name. The public place page, the editor
  (`placeNameUse`, with the first and last year) and the list of shows of one name
  (`showsOfNameWhere`) all read it; the words are `nameYearsText` and `nameInUseWords`. A reorder,
  a removal or a new name that changes the latest name puts a line in the review (`notes` of
  `BuiltEdits`, `latestNameChangeWords`). A draft kept before names held notes and citations is
  filled with `[]` when it opens (`keptPlaceDraft`). Each stored name has its own notes and citations (a name is its own
  record), saved with `noteEdits` and `citationEdits` of `src/lib/records/panel-edits.ts`; a new
  name gets them after its first save. Shows move to another name of their place with the compound
  action `switch_place_name` (`src/lib/data/compound/place-names.ts`): the admin shows list, opened
  for the shows attached to one place, offers it with ticks (`switchShowNames`), and the MCP
  `preview_action` tool calls the same builder. A place inside itself, at any depth, is refused by
  save rule 19. A source has its key, kind, other names, contents (work, version ID, place in
  the source, order), creators, the five rights fields, and, when it has no Zotero link, its title and
  date. A linked source shows title, date and creators read-only, and the form never sends them (rule
  22 also refuses them in the save). A creator has no `rev`, so the save cannot update one: a changed
  creator is a create at a new position after the stored ones and a delete, which moves it to the end.
  A new content has no version picker: the version is its ID. A content row moves with ↑ and ↓
  (`moveContent`, `src/lib/sources/content-order.ts`), which numbers the rows in the new order. The
  **extracted text** (item 150: Zotero owns the metadata, the archive owns the text) is edited in
  the "Text (private)" section for every source, a linked one too. Rule 22 leaves it out, the Zotero
  sync never touches it, and it is capped at `SOURCE_TEXT_MAX` (`src/lib/validation/source-text.ts`),
  so a draft that keeps it twice fits `MAX_DRAFT_LENGTH`. No public read selects it (the leak test
  has a source with a `zzleak` text). The shared parts are the work
  editor's: `cleanNames` (`src/lib/records/edit-values.ts`) cleans the other names of a person and a
  source. The list pages (section 12, *Editable lists*) already offer event kinds in place of show-group
  kinds. (test: `src/lib/places/place-edits.test.ts`, `src/lib/sources/source-edits.test.ts`,
  `tests/db/place-source-editors.test.ts`, `tests/e2e/admin-place-source-editors.spec.ts`)
- **The show editor** (`/admin/shows/[id]`). **One address per record (HSA-324):** every editor is at
  `/admin/<kind>/<id>`, there is no read-only summary page, and the old `/edit` address answers
  with a permanent redirect (`next.config.ts`). A link in the admin never names `/edit`. (test:
  `src/app/admin/record-address.test.ts`, `tests/e2e/admin-record-address.spec.ts`) The page reads the show once through
  `getShowEditData` (`src/lib/data/shows/edit.ts`: a fixed number of queries) and passes plain
  values to `ShowEditor` (`src/components/admin/show-editor/`). **The editor saves as a draft,
  then a review.** The page holds one draft, a working copy of the show (`src/lib/shows/draft.ts`),
  and the base it started from. No part saves on its own: each part writes into the draft through
  `useEditor().update`. The server keeps the draft (*Server drafts and the review step* below), so
  it comes back on return, on any device, with a line and a Discard button. `buildChanges`
  (`src/lib/shows/draft-changes.ts`) compares the working copy with the base. It returns one
  change for each new, changed or removed record, with the edits in the shape of the MCP tools
  (`{op, type, id?, rev?, ref?, fields}`; a new record that hangs from a new record uses `ref`),
  the `rev` from the base, and before and after lines. Rows with a change show a coloured edge and
  a word (New, Changed, Removed). The top bar (`top-bar.tsx`, with `DraftBar`) shows the change
  count, the evidence (named once for the draft), Discard, and "Save 1 change" for one change or
  "Review and save". Problems, conflicts and the review open in a drawer under the top bar.
  The review lists every change with a tick, and under the ticks the server's preview of the
  ticked changes, made again when a tick changes. Save applies that preview as one changeset;
  unticked changes stay in the draft (`draft-rebase.ts` brings the
  draft up to date after a partial save). A version conflict shows per change through
  `SaveProblems` and the draft stays. The parts are the show fields (see *The show's own facts*
  below; place and place name, band, billed as, status), the bill, the sets
  (add, set type, reorder), the segments (**one row each, typed from the keyboard**, see below; a new row comes from "Add a row", the "+" between rows or Shift+Enter, and no other form adds one; edit
  work, delivery, extent including aborted, segue, portion note and summary; move) and the
  record panel of the show, each stored set and the opened row (notes and mentions; catalogue:
  *Editor panel*). A new set or row gets its panel once it is saved. `src/lib/shows/draft-ops.ts` holds what the editor does to the draft, as pure
  functions. A moved segment changes only its own `sortKey`. Talk (spoken, with no work) hides extent and portion; a spoken segment with a work recites it and keeps its extent. A work picker shows each work's variants.
  `RecordPicker` searches by name through `searchPickerAction`, which is read-only and ADMIN only.
  **Search boxes behave one way (HSA-406).** A box that picks a record (the header search, every
  `RecordPicker`, the results page box, the note finder "Attach a note from elsewhere") is the shared `Combobox`
  (`src/components/ui/combobox.tsx`, with `useSuggestions`: one debounced request, which returns an
  answer only for the text now in the box, so no key or click picks from an older list): matches show
  under the box as you type; the arrow keys, Enter and a tap pick one;
  Escape closes it; "+ new …" is the last choice where a picker offers it, and shows after the matches.
  The results page box is `SearchBox` with `initial` (it asks for nothing until it has the focus). The
  title field of a setlist row (`title-field.tsx`) uses `useSuggestions` only: it keeps its own keys
  (Enter, `>`, Alt+arrows) and list.
  A box that filters a list (public lists, admin lists) is a form that uses `useLiveForm`
  (`src/components/ui/list/live-form.tsx`): the list narrows as you type and the address keeps every
  choice, so a view is still a link and the form still submits with no JavaScript. The admin list
  (`SearchForm`) also keeps its last search for the browser session, shows a × to clear it and never
  shows a box that disagrees with its address. No page keeps its own copy of either pattern. (test:
  `tests/e2e/search-boxes.spec.ts`, `tests/e2e/search.spec.ts`, `src/components/ui/use-suggestions.test.tsx`, `tests/e2e/admin-show-title-field.spec.ts`, and the note finder in `tests/e2e/admin-show-panel-fields.spec.ts`)
  (test: `tests/db/show-editor.test.ts` including the MCP preview of a draft's edits)
- **The show editor's layout** (HSA-349). The page uses the whole screen width (`AdminShell` with
  `wide`: a header of one line, and the page draws its own h1). At 1280 px and wider the editor is
  a sticky top bar of one line, then three columns, each its own scroll area: the show's facts on
  the left (300 px; a field's label sits left of its control through `.editor-form-grid` in
  `globals.css`; a field's hint is small text under its control), the setlist in the centre, and a
  rail on the right (300 px, `editor-rail.tsx`) with the tabs *Old site*, *Public page* and
  *Stored facts* (the read-only review of the show). The window itself does not scroll at 900 px
  and wider: the columns fill the height under the admin header and the top bar. The editor works
  on desktop and tablet landscape (HSA-362). **From 900 to 1279 px** (the `split` breakpoint in
  `globals.css`) it has two columns: the show's facts (280 px) and the setlist. The rail is a
  drawer of 360 px over the setlist, under the top bar. The top bar's button "Old site · Public
  page · Stored facts" opens and closes it; so do Esc and its Close button. The focus goes to its
  tab when it opens and back to the button when it closes. At that width the top bar stays one
  line: the previous and next links show only arrows, the band and the public page link are not
  on it, the evidence reads "Evidence" and the review names the choice. Row controls are at full
  strength under 1280 px (a touch screen has no hover), and a touch screen (`pointer: coarse`)
  hides the drag handles: ↑, ↓ and the row's menu move rows there. Under 900 px the columns stack
  in that order. A set's header is one line (name, row count, set type, cite
  mark, the set ⋯ menu) and one line of disclosure links. The set ⋯ (HSA-355) holds move up and
  down, join with the set above, cite the whole set, copy reference, changes to this set and
  delete set. The drawer under the top bar has a maximum height and its own scroll at every width.
  The top bar holds the breadcrumb, the show's title (`adminShowName` of the labels module) and
  band, the Show ⋯ menu (cite the whole show, copy reference, changes to this show; HSA-355), the
  previous and next show, the public page (a new tab) and the draft's controls.
  (test: `tests/e2e/admin-show-layout.spec.ts`)
- **Compact controls in the show editor** (HSA-361). The show's facts and the opened row use the
  compact parts of `src/components/admin/ui/compact.tsx` and the `COMPACT_*` classes of
  `styles.ts`: 32 px controls sized to their content, never under the 24 px target. One fact is
  one `Line`: the label in a column of 120 px (96 px in the left column and 100 px in the opened
  row, through `--line-label`, so a choice group fits one line at 1440 px beside a scrollbar),
  then the control, its "how sure" (`HowSure`, a small select, muted when "Confirmed") and its
  cite mark (dotted "cite" text). A hint is small text under the control; in the left column it
  runs under the whole line. A record picker with `compact` is one line: its record's name is the
  link, and "Find" and "Clear" are small text buttons. A choice of up to six options is
  `Segmented`: a row of buttons that is a group of native radios. The other editors keep the 44 px
  controls. (test: `tests/e2e/admin-show-layout.spec.ts`; review: R9 for the rest)
- **The show editor's header** (S15, S18, HSA-336). `ShowNeighbours` (`show-header.tsx`, on the
  top bar) links the shows just before and after this one in the one show order (`editNeighbours` in
  `src/lib/data/shows/edit-neighbours.ts`, on `showNeighbours` of the order module), private
  shows too; at an end of the archive it says there is none. A link keeps the draft on the server
  before it opens the other show (`keep` of `useShowDraft`), and its hover says so. `ShowReference`,
  at the foot of the left column (HSA-361), shows the show's slug and ID, each with a copy button (`CopyButton`,
  `src/components/admin/copy-button.tsx`): the reference an agent's tools take. (test:
  `tests/db/show-order.test.ts`, `tests/db/show-editor.test.ts`,
  `tests/e2e/admin-show-header.spec.ts`)
- **The show's own facts** (S8, HSA-334). `showChange` (`src/lib/shows/draft-show.ts`) builds the
  one update of the show from the fields that differ from the stored show, so a value set and set
  back, or the same date typed another way, is no change. **Date:** one box read by
  `parseDateText` of the partial-date helper; it writes `dateYear/Month/Day` and
  `dateEndYear/Month/Day`. A stored date the box cannot read (a one-day range) opens as "no
  date"; when the box then changes, it writes all six parts, so no old part stays (the same for
  an order of 0). `datePreview` shows under the box how the show's page will read the
  date (`publicDate` of the wording module), or what is wrong. "Date as written" stays. The "date
  not certain" tick sets `dateCertainty` (off: confirmed; on: probable or possible). **Time**
  (item 95, amended): the label, the scheduled time with how sure, and the order on the date. The
  save's rule 5 refuses two shows on one date with the same time, or none, and no distinct orders;
  the form shows its words. The box takes 00:00 to 23:59: the shared save cannot write 24:00 yet
  (Prisma stores it as 00:00), so a stored 24:00 stays as it is until the box changes. **Show
  type** and **status**. The **public mark** and the **page text** are in the record footer
  (below), through `panelValues`. **Did Hunter perform:** "no" is Hunter's absent show-level `LineupEntry` (item 127), the entry
  the lineup section marks. `setAbsent` and `isAbsentAt` (`src/lib/shows/draft-lineup.ts`) are the
  one way both controls read and write it, so they always agree. `getShowEditData` finds Hunter by
  `HUNTER_KEY`. How sure writes `hunterParticipationCertainty`. A draft kept before the one date box
  opens with its three boxes as one (`fillShowFields`). (test: `src/lib/partial-date.test.ts`,
  `src/lib/shows/draft-show.test.ts`, `tests/db/show-editor.test.ts`,
  `tests/e2e/admin-show-facts.spec.ts`)
- **Lineup of the show and of a set** (HSA-233, data-model item 84). The editor never types the
  band's members: `readLineups` (`src/lib/data/shows/edit-lineup.ts`, one query) reads them for
  the show's band and each set's band on the show's stored date, through `membersOn` of the
  membership module, the rule the public show page also calls. The section "Lineup for the show"
  and the control "Someone for this whole set" in each set header
  (`src/components/admin/show-editor/lineup-section.tsx`) show the members with their instruments
  (the band entry's, else the person's defaults) and a link to the band, which owns the members.
  A click on a member adds a show-level or set-level `LineupEntry` with `absent` true; a second
  click takes it back. A guest is an entry for a person who is not absent: picking the person
  copies the person's default instruments in (`instrumentIds` of the person picker result), and
  the instruments, "sings" and how sure can change. **One line per person** (HSA-354): the
  person, what they play, sings, counts as (`memberOverride`: by band dates, member or guest;
  `COUNTS_AS` in `draft-words.ts`), how sure, present or absent, and the entry's ⋯ menu, for
  members and guests alike (`PersonLine`, `GuestLine`). A member's first changed fact makes an
  entry of the guest's shape through `setFacts`, starting from the instruments the line shows
  (`instrumentsAbove` in `draft-inherited.ts`: the nearest entry above, else the band's,
  `EditLineupMember.instrumentIds`). A new entry has no instruments of its own until the
  curator picks some (`follows`). The line shows, and the save writes, the current instruments
  above it, read when needed (`instrumentsAbove`), so a copy never goes stale. A new entry set
  back to the defaults is dropped. A stored absent entry that "Back at this show" took away returns to
  removed when the facts are set back. A cleared member entry has a "Keep" button. The remove
  and clear actions of a line are × icon buttons (`IconAction`, see *Remove, clear and delete are icon buttons*); the full words are the
  accessible name and the tooltip. A trash icon, not ×, deletes a record. The draft holds the
  entries (`src/lib/shows/draft-lineup.ts`: `toggleAbsent`, `addGuest`, `lineupChanges`); the
  review shows one change for each, and a set-level entry on a new set waits for the set. The
  edits are built by `entryCreateEdits`, `entryUpdateEdits` and `entryDeleteEdits` of the editor panel module,
  which the band editor calls too. A draft kept before the lineup existed opens with its lineup
  filled from the stored show (`fillLineup`). Marking Hunter absent makes the show Hunter-absent
  (item 149) through the same entry. The members follow the stored date, not a date changed in
  the draft. A new person made in the same save is not built yet. (test:
  `src/lib/membership/members.test.ts`, `src/lib/records/lineup-entry-edits.test.ts`,
  `src/lib/shows/draft-lineup.test.ts`, `tests/db/show-editor.test.ts`,
  `tests/e2e/admin-show-lineup.spec.ts`)
- **Who played and sang on one song** (HSA-234). The opened row has the section "Who played and
  sang" (`src/components/admin/show-editor/segment-who.tsx`). "From the show" lists the lineup
  the song inherits, from the draft: `inheritedAt` (`src/lib/shows/draft-inherited.ts`) reads the
  draft into facts and calls `inheritedLineup` of the membership module, which calls
  `lineupState`. A click marks a person "not on this song" (a segment-level `LineupEntry` with
  `absent` true); a second click takes it back. Each inherited person has the same one line as a
  show member (`PersonLine`, HSA-354), so their instruments, sings, counts as and how sure can
  change for this song only. "Also on this song" holds the song's guests with
  the same controls as a show or set guest (`GuestLine`, `GuestPicker`, `addGuest`). "Sung by"
  (HSA-353, `vocals-table.tsx`) is a table with one line per `VocalEntry`: the person or an
  unknown singer (`personId` null: not Hunter, not known; "+ Unknown singer"), the role (lead,
  harmony, backing), the scope (the whole row, a passage of the row's work from
  `workPassagesAction`, which leaves out motifs; or a short description in `scopeNote`) and the
  singer's own delivery
  (blank: as the row). No entry means the work's default singer applies. A song has one lead of
  the whole row at most; a lead of one passage is not the song's lead (`leadOf`). "Whole row"
  means what the save stores: a blank description is none (`isWholeRow` reads `storedScopeNote`).
  `addSinger` adds a singer, or brings back a removed stored entry of the same person, role and
  scope, so remove, add, remove and add again is no change; keeping a removed lead runs the same second-lead
  check. A stored passage of another work shows as "(another work)", and save rule 13 refuses it. A singer has no
  "how sure": the model has none (`src/lib/shows/draft-vocals.ts`: `addSinger`, `setVocalRole`,
  `setVocalScope`, `setVocalDelivery`, `vocalChanges`). The draft holds every vocal entry of the
  segment, of part of the song too. The entries hang from the segment, so
  a moved row keeps them and a deleted row takes them (`withParts`); a song made in the same save
  has its entries wait for it. `chipsOf` (`src/lib/shows/setlist-row.ts`) shows only the
  exceptions, from the draft: "+ name" for a guest (guest or member comes from `entryRole`),
  "name sings", "− name" for a person not on the song, "lead: name", with the passage or description of a lead of part of the song. A new person made in the same save is not built yet. (test:
  `src/lib/membership/inherited.test.ts`, `src/lib/shows/draft-vocals.test.ts`,
  `tests/db/show-editor.test.ts`, `tests/db/editor-mcp-sync.test.ts`,
  `tests/e2e/admin-show-lineup.spec.ts`, `tests/e2e/admin-show-singers.spec.ts`)
- **The opened row** (HSA-229, HSA-349). The chevron at the end of a row's line, or "Details" in
  its "⋯" menu, opens the panel under the line, at the full width of the setlist
  (`segment-details.tsx`, `segment-played.tsx`). One row is open at a time: the open key is in
  `RowToolsProvider`. The opened row comes fully into view; on a wide screen its details scroll in
  their own box, so the line stays above them and nothing slides under it. It lists all the row's
  chips first, then four bands, each with a small label on the left: *What* (the work with how
  sure, or talk with "It recites a work…"; the work's page; words from and tune from,
  each a catalogue picker with how sure; the version of the words and of the tune, from
  `workVersions` in `src/lib/data/picker.ts` through `workVersionsAction`), *How* (delivery,
  extent, cut at the start or end, gaps, the portion note, how sure it was played, and the join to
  the next row), *Who* (spoken by, on any row: blank is Robert Hunter, and picking him stores no
  person: `setSpeaker`; then who played and sang) and *Words & notes* (what was sung: the variants
  used, the passages covered and the renditions, HSA-372, below; then the public
  summary with its count, the words as heard (private), transcribed by, the words-public switch,
  and the row's record panel). The draft holds every
  segment field (`SegmentDraft` in `edit-edits.ts`; `segmentValues` writes the columns), so each
  change goes into the draft at once and the review counts net differences per segment.
  `src/lib/shows/draft-details.ts` holds what the panel does to the draft; `draft-segment-lines.ts`
  writes the review lines and leaves a new segment's defaults to the database. A draft kept before
  the panel opens with the missing fields from the stored segment (`fillSegmentValues`). (test:
  `src/lib/shows/draft-details.test.ts`, `tests/db/show-editor.test.ts` → "the opened row",
  `tests/e2e/admin-show-opened-row.spec.ts`)
- **What was sung** (HSA-372, `segment-words.tsx`, `segment-renditions.tsx`), in the opened
  row's *Words & notes* band. "Variants used, of <words version>" ticks the variants of the row's
  words version (from `versionVariantsAction`, `versionLyrics` of `src/lib/data/picker.ts`); with no
  words version none can be picked, and while a tick exists the words version is locked
  (`wordsVersionLocked`). "Passages covered, in order" is empty until someone checks the tape;
  "+ Fill in from the words version" lists its places; × records a stored passage as left out (Keep
  takes it back); "+ Add a passage" picks one of the work's passages (`workPassagesAction`) or makes
  a plain one in the same save ("+ New passage: verse 3", `newPassageLabel`); drag the number, or
  Alt ↑ and Alt ↓ (`altMoveKeys`, `src/components/admin/ui/alt-move.ts`, which a lyric place uses
  too), reorders. Positions come from `uniquePositions`. A rendition needs only a description; its
  passage, which time (only when the passage comes more than once), how, the words as sung, first
  known from and origin (`OriginPicker`, shared with a variant) are optional. Leaving out an entry
  a rendition names clears the rendition's which time in the same save, and the entry's delete
  waits for that change. The draft is `src/lib/shows/draft-lyrics.ts` (pure: `tickVariant`,
  `fillFromVersion`, `addEntry`, `addNewPassage`, `leaveOut`, `keepEntry`, `moveEntry`,
  `moveEntryTo`, `addRendition`, `patchRendition`, `removeRendition`, `whichTimes`,
  `fillLyrics`); its changes are `lyricChanges` (`draft-lyric-changes.ts`), each row's new
  passages first, then entries, ticks, renditions, and removed entries last. A row's chip counts
  its renditions ("1 rendition"). `withSegment` and `segmentOf` (`src/lib/shows/draft-segment.ts`)
  change one row of the draft, for the singers and the lyrics. "+ Declare a variant" is inert for
  now. (test: `src/lib/shows/draft-lyrics.test.ts`, `tests/db/show-editor.test.ts` → "words and
  notes", `tests/db/editor-mcp-sync.test.ts` → "… (HSA-372)",
  `tests/e2e/admin-show-words.spec.ts`)
- **The record footer** (HSA-351). The show, each set and the opened row end with one footer
  (`record-footer.tsx`): the "Public" check box and "+ Page text", which opens the record's page
  text (`Entity.pageText`) in `PageTextField`, the shared panel's control with its Markdown
  preview. The show's footer closes "The show" in the left column; a set's is at the foot of its
  "Band and why incomplete" disclosure; the row's is under *Words & notes*, with Close on its
  line. `getShowEditData` reads both fields of the show, each set and each segment through
  `PANEL_ENTITY_SELECT` and `panelFieldsOf`; the draft carries them in `ShowDraft`, `DraftSet`
  and `SegmentDraft`, and `panelValues` names them for the save. A new set or segment starts with
  `NEW_RECORD_PANEL_FIELDS` (no text, public) and writes a field only when it differs. The review
  lines "Page text" and "Who sees it" come from `pageRows` (`src/lib/changes/draft-change.ts`, with `word`, `yesNo` and `whoSees`). A closed row that
  is not public shows a "private" chip. A draft kept before the footer opens with the stored
  values (`fillSetFields`, `fillSegmentValues`). (test: `src/lib/shows/draft-page.test.ts`,
  `tests/db/editor-mcp-sync.test.ts`, `tests/e2e/admin-show-footer.spec.ts`)
- **The record panel's own fields** (HSA-358). The footer is the shared
  `src/components/admin/record-panel/record-footer.tsx`; the show editor's `record-footer.tsx`
  only ties it to the save state. It ends the ⋯ panel of a bill row, a lineup entry and a singer
  entry, whose page text and public mark the reads take through `PANEL_ENTITY_SELECT` and the
  draft keeps on the entry (`DraftBillEntry`, `DraftLineupEntry`, `DraftVocal`). They save in
  the entry's own update (`pageUpdate`, `src/lib/shows/draft-entry-page.ts`); `patchEntryPage`
  sets them by the entry's key, and `fillEntryPages` fills a kept draft. A mention
  (`PanelMention`) has its date in one box like the show's (`date`, `dateAsWritten`,
  `dateCertainty`; `dateBoxPreview`, `spanColumns` and `spanOfColumns` of
  `src/lib/partial-date.ts`), a note (`Reference.note`), how sure, and its own footer. A new
  mention sends only the fields that are not a new record's. A stored mention cites its own
  record: `readPanels` gives it a panel under its key (`ref-<id>`, `mentionPanelKey`) with its
  citations, read in the same citation query; a removed mention is a delete `withParts`, and the
  review counts its citations. "+ Attach a note from elsewhere" finds stored notes by their text
  (`findNotes`, `src/lib/data/shows/note-search.ts`: at least `NOTE_SEARCH_MIN` characters, at
  most 10, one query; `findNotesAction` in `src/app/admin/picker-action.ts`) and `attachNote`
  adds a `NoteAttachment` only; a Note the record has is not attached twice, and a Note being
  attached is never deleted with a removed copy. (test: `src/lib/shows/draft-entry-page.test.ts`,
  `tests/db/editor-mcp-sync.test.ts`, `tests/e2e/admin-show-panel-fields.spec.ts`)
- **Setlist rows** (HSA-225, HSA-349). A closed segment is one line 36 px tall: the drag handle,
  the tick, the number, the title field, the chips (the first three, then "+n"), the count of its
  citations (`citationCount`), the segue button, ↑, ↓, ×, "⋯" and the chevron. The line's
  controls (`ROW_CONTROL` in `editor-context.tsx`) are muted at rest and at full strength while
  the row is hovered or holds the focus; they never move. Only a title that no work takes adds
  a second line, with its three choices. The state of a row comes from
  `rowState` (`src/lib/shows/setlist-row.ts`): blank, unresolved (a typed title that no work
  takes), work, new work, talk or unknown song. `src/lib/shows/draft-rows.ts` holds what a row
  does to the draft, as pure functions. The title field (`title-field.tsx`) asks
  `searchWorkSuggestionsAction` for up to six works. `searchWorkSuggestions`
  (`src/lib/data/work-suggestions.ts`) matches the title, the other names and the variant names,
  folded with `foldName` (`src/lib/fold-name.ts`: no case, accents, "&" or punctuation), in the
  order exact, starts-with, contains. Keys: ↑ ↓ move, Enter picks and goes to the next row (a new
  blank row when the next row is filled or the set ends), ">" does the same and marks a segue,
  Shift+Enter adds a row above, Backspace in an empty new row removes it, Escape closes the
  suggestions. Leaving a title that is exactly a work name picks it. A title with no match shows
  New work, Talk and Unknown song. New work puts a `Work` create with a `ref` before the segment
  in the same change, so one save makes both (the draft needs a work kind: `defaultWorkKindId`,
  "Song" when the list has it). Talk is a spoken segment with no work. Unknown song is a segment
  with no work and no delivery, never a fake work. The text typed for talk or an unknown song
  goes into the summary when the summary is empty. A blank new row saves nothing; a typed title
  with no choice blocks its change in the review. Chips (`chipsOf`) show only what differs from
  the default: a delivery other than the work's default (a work with none is sung), an extent
  other than complete (talk has none), a cut at the start or end, gaps, how sure when not
  confirmed (`certaintyNote` of the wording module), where the words and tune come from, a speaker
  other than Hunter, a guest, a lead singer and the count of renditions ("1 rendition",
  HSA-372). The opened row's *Words & notes* band edits what was sung (*What was sung*); the
  "Lyrics ›" link comes with the lyrics screen. (test: `src/lib/fold-name.test.ts`,
  `tests/e2e/admin-show-layout.spec.ts`)
- **Row actions** (HSA-226). A row keeps only the frequent controls: a drag handle, a tick box,
  the segue button, ↑, ↓ and × (delete, `row-controls.tsx`). One "⋯" menu holds the rest
  (`row-menu.tsx`, a real menu button: Enter, Space and ↓ open it, ↑ ↓ Home End move, Escape
  returns to the button): Details, Setbreak before this row (not on the first row), Move to each
  other set, Move to a new set, Insert a row below and Mark as talk. A "+"
  between two rows, and after the last row, inserts a blank row exactly there. It takes no
  height: a button in the left gutter, on the boundary and clear of every row, shown on hover or focus. What
  the actions do to the draft is pure code in `src/lib/shows/draft-moves.ts`: `relocate` moves
  rows to a place in any set (a set is a flat list, item 148; `src/lib/shows/flat-sets.test.ts`
  keeps the editor free of container code); `stepRow` and `stepRows` move one place
  and cross into the next or the previous set past the first or last row; `breakBefore` makes a
  new set and moves the rows after the break into it; `removeRows` and `restoreRows` delete and
  bring back. Alt+↑ and Alt+↓ in the title field step the row. Drag uses the native browser drag
  on the handle: a drop on the top half of a row goes before it, on the bottom half after it, on
  a set's blank area at its end. A ticked row drags with every ticked row. Ticking is state in
  `RowToolsProvider` (`row-tools.tsx`); Shift-click ticks the range in reading order. The bar for
  ticked rows (`row-bars.tsx`) offers Up, Down, Move to, Delete and Clear. A row that moves to
  another set changes its `setId` (and its place) in its change; the sort keys of the new set
  come from the same code as for any move. **Delete** (HSA-356): a row delete never asks. The
  row, new or stored, is marked `removed` at once and stays in its place. Its line becomes a
  one-line strip (`DeletedStrip`, `row-bars.tsx`): "Deleted: 14 · title, with 1 note, 3 citations
  · Undo". `deletedRuns` builds the strips; ticked rows deleted together that sit next to each
  other share one strip with "Undo all". `restoreRows` brings the rows back with everything that
  hung from them. The strip stays until the draft saves or is discarded; the save skips a removed
  new row. A set delete still asks first, lists what goes, and offers "Join with the set above
  instead" when a set is above. Undo after a set delete restores the whole draft as it was
  (valid until the next change). `getShowEditData` reads what hangs from each segment
  with `collectParts` of the compound-actions module (lyrics entries and variants, vocal entries,
  lineup entries, citations, notes). The change for a deleted row is one delete with `withParts: true`:
  the shared save walks the same parts and writes all of it in one changeset. A note that no other
  record uses goes too. A row's lyrics move and delete with the
  row. (test: `src/lib/shows/draft-moves.test.ts`, `tests/db/row-moves.test.ts`,
  `tests/e2e/admin-show-row-delete.spec.ts`)
- **A work's lyric page** (`/admin/works/<id>/lyrics`, HSA-369). The route is
  `src/app/admin/(frame)/[kind]/[id]/lyrics/page.tsx`: any kind but `works` is not found. Never add a static
  `src/app/admin/works/` folder: it would hide `[kind]` for every work editor address. The proxy's
  matcher has `/admin/:kind(works)/:id/lyrics`, so an unknown work is a real 404. The work editor
  links it ("Lyrics ↗"). The page reads the work once (`getLyricsEditData`) and holds one draft
  (`src/lib/lyrics/`, catalogue: *Lyric page draft*), kept with `useKeptDraft` under the draft kind
  `lyrics` and the work's ID (`useLyricsDraft`). Review and save always opens the review
  (`useServerReview`, `ServerReviewPanel`), with the draft's changes above the server's preview;
  when the standard version changes it says "Rows keep their words version." Three columns at
  1280 px and wider: the work, its versions of the words (with the "Shown by default" radio, which
  sets `Work.displayVersionId`) and of the tune, and its passages (a list only) on the left; the
  opened version in the centre; "Where it varied" and History on the right. The version band: name
  (needed), name on the setlist, words or tune, date with how sure; first known from (a person or a
  band) and changed by, each with how sure and a cite mark; kind of evidence; based on (each entry
  has ×); words taken from (a book with its page, or his performances, cited as recordings) with a
  cite mark; wording reviewed and wording public; "Carried by" (read-only); then the record panel
  and footer. The version's ⋯ cites the whole version and deletes it; the trash button is disabled,
  with its reason, while a row, place or variant uses the version. A new version has no citations
  or panel until it saves. History lists the newest changes of the work, its versions and their
  based-on entries, a deleted version too, each with Undo; since HSA-370 also its places and passages.
  **Places (HSA-370):** a words version's "Places" band lists every place in the sung order with its
  number, passage picker (an earlier passage makes a repeat; "+ New passage"), words in full,
  "Starts a printed stanza", × (remove) and the shared entry ⋯ (insert below, move up and down,
  split into two passages, join with the next place, then its notes, mentions and changes). Alt ↑
  and Alt ↓ on a place, or a drag of its number, move it. Split asks one question when the passage
  sits at other places: split it there too, or keep it on the first part (the default).
  **Passages (HSA-370):** listed under the versions; each opens in place with its label (and the
  proposed label beside it), role (not set and the five), description, "Where it is used" (places,
  variants, the rows by how they use it, each linked to the row in the show editor, credits; else
  "none"), the trash button, greyed out while a row uses the passage with the rows listed in the
  save's words, and its record panel. After a change of role or order the draft adds one change,
  "Labels: …", and the save writes those labels. A kept draft from before HSA-370 is not
  restored (`isCurrentDoc`). Motifs are not edited here. Variants are HSA-371. The small selects (`HowSure`, `Choices`) are shared from
  `src/components/admin/ui/choice-select.tsx`, and the trash button is `IconAction`
  (`src/components/admin/ui/icon-action.tsx`, `icon="delete"`). (test: `src/lib/lyrics/draft.test.ts`,
  `tests/db/lyrics-editor.test.ts`, `tests/e2e/admin-lyrics-versions.spec.ts`; HSA-370:
  `src/lib/lyrics/labels.test.ts`, `src/lib/lyrics/draft-places.test.ts`,
  `tests/e2e/admin-lyrics-places.spec.ts`)
- **Old-site data in the editor** (HSA-261). `getShowEditData` reads `Show.legacyData` and
  `legacyParts` (`src/lib/shows/legacy-view.ts`) turns it into labelled parts: contributor
  credits, the raw entries, old private notes, the original billing text and the etree show ID.
  `LegacyPanel` shows them read-only in the rail's *Old site* tab, beside the setlist. A show with
  none says so there. Only the
  admin editor reads this; no public read selects it. (unchecked: no kept test)
- **Server drafts and the review step** (HSA-310; architecture 3.8 and section 5). Every editor
  (show, work, person, band, place, source) keeps its draft on the server, one per person per
  record, in the `drafts` table: `loadDraft`, `saveDraft` and `discardDraft`
  (`src/lib/data/drafts/index.ts`, ADMIN only; the key shape is `draftRefSchema` in
  `src/lib/validation/drafts.ts`). The page reads the kept draft and hands it to the editor. Each
  editor keeps its state through the one hook `useKeptDraft`
  (`src/components/admin/drafts/use-kept-draft.ts`), through the Server Actions in
  `src/app/admin/draft-action.ts`: it keeps the state a moment after each edit and clears it when
  the state holds no change. The record editors wrap it in `useRecordDraft`
  (`src/components/admin/record-editor/use-record-draft.ts`); the show editor in `useShowDraft`. A
  draft keeps the record as it was read, with its `rev`: when the record is newer, the editor says
  so, and a save shows both versions. A good save clears the draft on the server (`draft` in
  `SaveInput`), or keeps the `remainder` of the body when only some changes were ticked, so the
  unticked changes are never lost. `useKeptDraft` marks a draft as held only after the server
  says so; a failed keep shows one plain message (`problem`) and the next edit tries again. A
  draft of one edit (one change in the show editor) saves at once with `saveAdminChanges`,
  unless the preview changes an address (the readout's address line with a `was`): the save then
  writes nothing and returns `{ status: "preview" }`, and the editor opens the review with it. A
  record editor's form is locked while its review is open. A larger draft opens the review step (`useServerReview`,
  `ServerReviewPanel` in `src/components/admin/drafts/`): `previewAdminChanges` returns the
  server's preview as cards (`previewReadout` of `src/lib/data/changes/pending.ts`, the same cards
  as an agent's open preview), including a new address and the old one it forwards from, and Save
  sends its token to `applyAdminPreview`. A preview the editor leaves is dropped
  (`discardPreview`). An agent's open preview has Apply and Discard on its page: the admin applies
  it by its number (`applyPreviewById`) with the agent's limits, and the change stays the agent's.
  (test: `tests/e2e/admin-drafts.spec.ts`, `tests/db/review-step.test.ts`,
  `tests/db/pending-preview.test.ts`)
- **Not built yet:** undo from the admin (the changeset keeps `before`), deletes from most admin
  screens (the show editor deletes only a bill entry and a note's link), drafts of new records
  (the key shape allows `new-…`, but no editor makes a new record yet),
  citations in the show editor, a new person made in the same save as a lineup entry, and merging records. The shared save can use the
  `delete` op later.

## 13. The public read layer

Every public page reads through `src/lib/data/public/` (HSA-177). One rule: a record is public when
its own flag (`Entity.isPublic`) is true and the record it sits inside is public too (HSA-269).

- **One visibility definition** (HSA-290). The rule is one table in code,
  `src/lib/data/visibility/rules.ts`: for each record kind, whose flags it follows. No database
  view or function holds it. The parents: a set's show; a segment's set and show (there are no
  containers, item 148, so the rule does not walk a parent chain); the segment
  of a portion entry, segment variant, vocal entry or rendition; the show, set or segment of a
  lineup entry; the show of a bill entry; the place of a place name. Every other record follows
  its own flag. A public read uses only these builders, all from the table: `visibleWhere(kind,
  viewer)` (a Prisma `where`; the admin viewer gets none), `visibleWithin(kind, inside)` (the same
  for a relation read inside a parent that the query already limits), `allOf(...filters)` (joins
  a visibility filter with a filter that has its own `AND`; never spread the two together), `visibleEntityWhere()` (a
  link to a record of any kind, such as a reference's target) and, in raw SQL, `visibleSql(kind,
  column)` and `visibleOrNoneSql`. A related record's name shows through `ENTITY_FLAG`, `isShown`
  and `publicName`, and a note through `PUBLIC_NOTE` and `isPublicNote`
  (`src/lib/data/visibility/filters.ts`): those test the own flag of a record that a row only
  points at. A public read never names `isPublic` itself. A new kind that a public read needs
  gets a row in the table first. (build: the lint rule; test: `tests/db/visibility.test.ts`
  checks the Prisma and SQL forms agree, and that no visibility view is left;
  `tests/db/agreement.test.ts` checks a private segment and a
  private set count nowhere)
- **Counts follow it.** A band gets a show from a public set only, and a private band gets none.
  A show at a private place counts at no place, not even the places above it. (test:
  `tests/db/agreement.test.ts` for a private set; unchecked for a private band or place)
- **Private fields come from the schema.** A doc comment `PRIVATE` in `prisma/schema.prisma`
  marks a field that no public read selects. `npm run db:content-model` copies the mark into
  `content-model.json`; `src/lib/visibility/private-fields.ts` reads it. The readout's
  "(private)", the agent's refused fields (the `AGENT-READ-ONLY` mark) and the read layer's check
  come from it. (test: `src/lib/visibility/private-fields.test.ts` fails when a marked field is
  missing from the list, and when a public read selects a private field)

- **Explicit selects only.** A public read lists its fields with `select`, never `include`. It
  never selects a private field: `Show.legacyData`, a private note, or a citation's excerpt. For
  the Show view's sources line, a citation gives its kinds only (source kind, recording type, "a
  contributor"). The Sources view (`show-sources-queries.ts`) also reads a citation's aspect,
  place, date and note, and its source, recording and contributor with their public flag.
  `buildCitation` drops a citation whose only evidence is private, drops the place when the
  source and recording are not public, and names a contributor only when the person is public.
  (test: `tests/db/public-show.test.ts`)
- **Text behind a flag.** Three private text fields may be shown when a flag allows them
  (`FLAG_GATED_FIELDS`). A read selects them only with the flag in its `where`, so a row without
  the flag is never read:
  `Segment.wordsAsHeard` and `Rendition.wording` need the segment's `wordsPublic`;
  `VersionPassage.wording` needs the version's `wordingPublic` (item 88). The reads are in
  `show-details-queries.ts`. (test: the same two test files)
  (test: `tests/db/public-show.test.ts` and `tests/e2e/public-show.spec.ts` seed a private
  value of each kind and search the result and the HTML)
- **Words as heard in the Show view** (HSA-262). The Stage talk section shows a talk's words as
  heard when its `wordsPublic` is true, with the summary above them. With no public words it shows
  the summary alone; with neither it shows only the label. One query reads them for the talk
  segments only (`getPublicTalkWords`, flag in the `where`). The words of a song stay in the
  Details view. (unchecked: no kept test)
- **A name of a related record** (band, place, work, person) shows only when that record is public
  (`publicName`, `isShown`). A private work gives the row "Title not public". (test:
  `tests/db/public-show-list.test.ts`)
- **A set is a flat list** (item 148). There are no containers: a segment has no parent column.
  The setlist module `src/lib/data/setlist/` reads the rows of a set in stored order
  (`flatRows`, and `forShow` for one show), `runs` finds the stretches joined by "runs into", and
  `improvisedPieces` finds the pieces for the reading view: a work with two or more stretches in
  one run, another song woven between them and at least one stretch spoken. A piece shows from
  its first stretch to its last stretch. A song after the last stretch is an ordinary row. No other code may nest rows or read a parent.
  (test: `tests/db/setlist.test.ts`, `src/lib/data/setlist/runs.test.ts`,
  `tests/db/constraints.test.ts`)
- **Hidden segments keep the structure.** The layer reads a private segment's order and join mark
  only, so a segue chain stays true across it (`dropWithJoins`). (test:
  `src/lib/shows/join-chain.test.ts`)
- **The show page** is `/shows/<slug>`. `src/proxy.ts` gives an unknown or private slug a real 404.
  The views are Compact, Complete and Sources (round 3, HSA-381). The plain address is the
  Compact view, the only indexed one; `?view=complete` and `?view=sources` are the other views
  (plain links in the band hero's tab row), and each carries a canonical link to the plain
  address. The Sources view, its tab and the links to it are for a signed-in admin only (HSA-419):
  the tab and links are `CuratorOnly` or `SourcesViewLink` (they ask `/api/viewer` after load, so
  the Compact and Complete pages stay the same for every reader; the page passes only the slug, and
  the link's text and address are built on the client), and `?view=sources` calls `mayViewSources`
  (`src/lib/shows/sources-access.ts`, on `getCurrentUser`); a reader who may not gets the Compact
  view. The old `?view=details` gets one 301 to `?view=complete` in the proxy. The sitemap
  (`src/app/sitemap.ts`) lists only plain addresses. The views, their labels and addresses:
  `src/lib/shows/show-views.ts` (one list). The header is `ShowHeader` on `BandHero`: the heading
  is the date in words (`publicDate`), the breadcrumb's last step the ISO `headingDate`, the pills `showFacts`, the bill and event line `showBillLine` (wording).
  Previous and next show (HSA-441): `getAdjacentPublicShows` walks the show index (the one show
  order; private and page-less shows skipped; no query of its own, as the same-event list reads
  the same per-request index) and names the two targets with `neighbourName` (labels module:
  "1983-12-17, Corte Madera"). `ShowNeighbours` draws them at the top and the foot; a missing end
  is left out. Checks: `tests/db/public-show-neighbours.test.ts`; `tests/e2e/public-show-neighbours.spec.ts`.
  Older comments that say "Show view" and "Details view" mean Compact and Complete.
  The Show view's setlist rules live in `src/lib/shows/setlist.ts`; the song numbers in the
  setlist module (`src/lib/data/setlist/numbers.ts`), from the counting module's marks. Only a
  public work keys a song number: each segment of a private work is its own song. The song
  number is not the admin's row number ("1.1"). The sources line in `src/lib/shows/sources-line.ts`,
  with `sourceCredits`, the public sources and contributors that the Compact view's Sources and
  credits card names. The Compact view's layout and cards are `CompactView`
  (`src/components/ui/show/compact-view.tsx`, HSA-383). The Complete
  view's rows and the reading view of an improvised piece live in `src/lib/shows/details.ts`; its
  extra reads run only for that view (`show-details.ts`). The Complete view is `CompleteView`
  (`complete-view.tsx`, HSA-384): `SegmentTable`, one full-width `DataTable` per set (the column
  labels are `SEGMENT_COLUMNS` in the wording module), then `BelowTable`, the existing cards and
  sections below it. An improvised piece's reading view (`ReadingView`) is the row's full-width
  `detail` line. A passage always shows by its opening
  words, never by a code such as "V3" (`src/lib/data/wording/passages.ts`). The Sources view
  (`SourcesView` in `sources-view.tsx`) is the claims card with the evidence, the same segment table
  plus a footnote for every claim with a citation, the reason for each claim that is
  not confirmed, the taper and the claims each recording supports, and the full source list in
  place of the sources line. It has no Who played card; the Lineup claim names the people. Its rules live in `src/lib/shows/sources.ts`; its two extra reads
  run only for that view (`show-sources.ts`). It is read-only and never says "verified" (item 29).
  (test: `tests/db/public-show.test.ts`, `tests/e2e/public-show.spec.ts`,
  `src/lib/shows/sources.test.ts`)
- **What Hunter sat out** (item 153, HSA-400). A song he sat out keeps its place in the setlist,
  in the muted grey (`text-muted`, which passes axe). The Complete view gives its row the footnote
  `HUNTER_SAT_OUT_NOTE` ("Hunter did not perform on this song."), in place of "Without Robert
  Hunter."; the Compact view lists the song in the Performance notes (`HUNTER_SAT_OUT_LEAD`) and
  gives the footnote to screen readers. A set he sat out greys all its rows. When the set's public
  lineup line says it (`setAbsenceSaid`), no row repeats the footnote; when only a private entry
  says it, each song row keeps the footnote. The counting module decides both (`hunterSatOutIds`,
  on `HUNTER_ABSENT`, private entries too; one query for one show or a page of cards) and the page
  reads `hunterSatOut` on the set and the segment: the page never decides absence, so the grey and
  the counts agree. A
  show he sat out is public, with no setlist and its credited public note (item 127); the legacy
  import makes every show on its reviewed list `SHOWS_WITHOUT_HUNTER` public. (test:
  `src/lib/shows/setlist.test.ts`, `src/lib/shows/details.test.ts`, `tests/db/counting.test.ts`,
  `tests/db/import-legacy.test.ts`, `tests/e2e/public-show.spec.ts`)
- **No page caching.** Every page reads fresh on each request (section 5). (review: R1)
- **Counting** (HSA-265, HSA-292). Every count is defined once, in code, in the counting module
  `src/lib/data/counting/`. No database view holds a rule. Each rule is a Prisma `where` in
  `where.ts`; every count asks the database for the rows that pass it. New code calls the module
  and never counts on its own. Counting follows the extent, never the delivery (data-model item
  146 as amended).
  - **One rule, three levels** (HSA-295). Each rule is cut into a show-, a set- and a
    segment-level piece, and each piece tests only its own record. A read from a segment nests
    the pieces bottom-up (`countedPlayWhere`); a read from a show nests the same pieces top-down
    (`showWithCountedPlayWhere`: the play index, the show list's song filter). Neither joins back
    to a level it came from. Never write a second form of a rule (raw SQL or a copy).
  - **Counted show** (`countedShowWhere`): public; its status is "took place", at any certainty; a
    show type that counts (item 30); no show-level lineup entry says Hunter was absent (item 127).
    A canceled, spurious or status-unknown show never counts. Hunter is the person with the key
    `HUNTER_KEY` (`src/lib/people/hunter.ts`), the key the import gives him.
  - **Counted play** (`countedPlayWhere`): a public segment, complete or partial, in a set whose
    type counts (not a soundcheck), at a counted show, with no lineup entry saying Hunter was
    absent from its set or from the segment (item 125). It is sung, played or spoken (a song
    recited whole counts), never a recording played on air (item 107). Its work's kind is ticked
    by default (item 94); `anyKind` drops that condition for a work's own page, so a poem's page
    counts its readings, but a poem is never a song play and sets no gap. A segment with no work
    that is not spoken is an unknown song and counts. A probable play counts (item 126).
  - **Heard** (`heardWhere`, `quotedWhere`): a fragment or an aborted segment, a segment of a set
    that does not count (a soundcheck), or a public "quotes" reference from a segment in a set that
    counts. Heard is never a play: it has no gap and does not move the next one.
  - **The counts:** `playIndex` (the counted shows with a counted play, in the show order: the ruler
    of every gap; kept for the request), `workPlays` (one row per show, with the gap, debut, last
    play and first heard; `includeHeard` adds the heard rows with their word), `workSummary`,
    `allWorkSummaries` (the song list), `showsWithPlays` (the show list's song filter),
    `countedIn` (the marks of a show's segments, in one read on `playedOrHeardWhere`: the show
    page and the show cards number from them in `src/lib/data/setlist/numbers.ts`, which
    decides nothing), `countedShowIds` and
    `countedShowFacts`, `showsAttachedToPlaces` (per place, not rolled up; the places module
    rolls them up) and `countedShowsAtPlaces` (the places come from the place tree),
    `showsByBand` and `bandShowIds` (a show counts once, under the band it is billed as; a guest
    set counts for no band), `bandSetOnlyShowIds` (shows where a band only played a set: listed
    apart, never counted), `personAppearances`. A
    count of a work reads only a public work. "Sang at" is in the membership module.
  - **Gap.** The gap of a counted play is the number of shows in the play index between it and
    the work's previous counted play. The play index is the counted shows with at least one
    counted play of any work (`playIndex`). The debut has no gap. A heard row (a fragment) has
    no gap and does not move the next one. `markPlays` (`src/lib/counting/play-marks.ts`) is the
    one place that works it out; `workPlays` and `showStats` call it. (test:
    `src/lib/counting/play-marks.test.ts`, `tests/db/counting.test.ts`)
  - **The gap rule** (owner, 2026-12-02): a gap counts only the shows in the play index. A show
    with no setlist, only talk or only a fragment counts as a show, but a gap skips it.
  - A raw SQL query that needs the counted shows takes their IDs from `countedShowIds`; it never
    states the rule again.
  (test: `tests/db/counting.test.ts`, `tests/db/agreement.test.ts`)
- **Song pages** (HSA-252, HSA-305). `/songs` lists the public works whose kind counts by default
  (song, instrumental) that have a counted play, with the times played, the first and the last show
  (`work-list.ts`). A song never played is not listed. Search, sort, three filters and page are in the
  address (`songListParamsSchema`, `src/lib/works/song-list.ts`): `wrote` (`writerKind`, labels
  module: Hunter alone, Hunter with others, others, traditional), `sang` (`singersByWork`, membership
  module: `singersOf` over the counted segments, the rule `sangAt` uses) and `with` (the shows of the show list's band and
  lineup filter, `filterShows`). A typed name finds people and bands through `findWho`. The title
  sort ignores a leading article. Only the plain list is indexed. `/songs/<slug>` takes `?sort=date|band|gap`
  and `?dir=desc` (`songPageParamsSchema`; a header click sorts, a second click reverses). It loads plays and summary from `workPlays` and
  `workSummary`: the layers line, the debut and last play, "first heard as a fragment" and every
  instance in one table: the rows that do not count (fragments, quotes, teases, soundchecks, aborted
  starts) are muted, say their kind and have no gap (`playSummaryLines`, wording). The page has no
  "Song" label, no "is a song" sentence and no Kind fact; a working title says so under the title.
  The page does not yet show the shows played while Hunter sat out, nor "used as a tune". `/songs/<slug>` reads through `getPublicWorkPage`
  (`work.ts`, `work-queries.ts`): the other names from `getPublicWork`, credits, usual singer,
  notes, versions and variants by name (no wording is selected), the sources that carry the work,
  "written about in", outside links and a suite's parts (item 143). `src/proxy.ts` gives an unknown
  or private slug a real 404. The pages say "the counts are provisional". Page text (item 144)
  has its field (`Entity.pageText`); the page does not show it yet. (test: `tests/db/public-songs.test.ts`,
  `tests/db/song-list-filters.test.ts`, `tests/e2e/public-songs.spec.ts`, `src/lib/works/*.test.ts`)

- **Place pages** (HSA-253). `/places` is the flat list of venues: a venue is a place whose kind is
  not country, region, city or village (`isVenueKind`, `src/lib/data/wording/places.ts`). Each row
  has its town, its region and its count of shows. Search (every name of the venue, and its town
  and region), sort (name with a leading article ignored, or most shows) and page are in the
  address (`placeListParamsSchema`); only the list with no search is indexed. Above the list sits
  the top of the tree, the places with no public place above them. **The place tree is the place
  pages themselves:** `/places/<slug>` is one level (country, region, city or venue), with its
  kind, the chain above it, the places directly inside it each with a count, its names, its notes
  and its shows. Each level is a page of its own and is in the sitemap. `getPublicPlacePage`
  (`place.ts`, `place-queries.ts`) reads it in a fixed number of queries; `src/proxy.ts` gives an
  unknown or private slug a real 404. A private place never shows in a chain, a list or a count
  line. A count at a place includes every place inside it (HSA-185). **Names in order and their use (item 81):** each
  name shows with the count, the first and the last show that used it, worked out from the shows at
  the place itself. A show with no name of its own counts for the latest name. No date is typed. A
  public note on a name shows under it. "Written about in", the outside links (verified IDs only)
  and the sitemap follow the song page. The page text (item 144) has its field (`Entity.pageText`); the page does not show it yet.
  The show page links its place name to the place page when the place is public and has a slug
  (`PublicShow.placeSlug`). The counts are provisional: the rules still open in HSA-29 are not
  applied. (test: `tests/db/public-places.test.ts`, `tests/e2e/public-places.spec.ts`,
  `src/lib/places/*.test.ts`)

- **Band and people pages** (HSA-254). `/bands` lists the public bands in two groups, Hunter's own
  and the bands he sat in with, each with its members and its count of shows. A band with no show of its own (it only played
  sets at other bands' shows) is not on the list; its page still works and lists those shows apart
  (HSA-425). `/bands/<slug>` shows
  the members with dates, instruments and the sings flag, the works written for the band, the notes,
  its shows, "written about in" and the outside links, on the band's theme. `/people` lists the
  public people with a page (the musicians by default; `who=all` adds the rest), with instruments,
  bands and a count of shows. `/people/<slug>` shows the bands with dates, every show with the
  part played (member or guest) and the instruments, the songs sung, the credits, the notes and the
  same foot sections. Lists and pages follow the place pages: the search, sort and page live in the
  address, only a list with no search is indexed, and `src/proxy.ts` gives an unknown or private
  slug a real 404. **One rule for the shows of a
  person** (`src/lib/people/appearances.ts`, pure; the same rules as the show page's lineup, item
  84): a member of a band on the dates of the member's entry (`mayOverlap`, section 4), a guest from an entry on the show, a
  set or a segment, a hand override, and no appearance at a show the person was absent from. The
  page and the list both call `appearancesOf`, so the numbers agree. The lineup is read in one SQL
  query that keeps public entries (through their show, set or segment) of public people and public
  bands only. A person read selects no private field (`email`), and the pages do not show `key`
  or `otherNames`. The show page links its band and each lineup name
  to these pages (`PublicLineupLine.personSlug`). The counts are provisional: the rules still open in
  HSA-29 are not applied. The page text (item 144) has its field (`Entity.pageText`); the page does not show it yet. The shows of a
  band do not use a set's band to make a person a member. (test: `tests/db/public-bands.test.ts`,
  `tests/e2e/public-bands.spec.ts`, `src/lib/people/*.test.ts`)

- **The shows index, the show list and the period pages** (HSA-251, HSA-306). `/shows` is the
  index (HSA-414): every counted show in one list in date order, with no paging. The six band-group chips
  filter it in place, and each year is a jump link to its place. The year pages stay (`listPublicShowIndex`).
  **One show is one performance:** a show is in the one band group of its own band (`groupOfShow`). The bands of
  its sets add no group, so the chip counts add up to "All bands". The set bands serve only the band-or-person text filter. With a text filter in the address (anything but `band` and `page`),
  `/shows` is the filtered list: the public shows with a page, in
  the show order (section 4), 100 to a page, under a heading per year. Each show is a **show card**
  (`src/components/ui/show/show-card.tsx`): the date, the place, the band, the status and the
  **compact setlist** (`src/lib/data/setlist/compact.ts`): songs only, one line per set, the songs
  the song numbers count, each once per run (a stretch of rows joined by "runs into"). Songs
  shown side by side in a run get "›" between them; the last song of a run has none. The fragments are
  named after the line. The same card is used on the period pages and on the home page. The filters are all in
  the address (`parseShowListQuery`, `src/lib/validation/show-list.ts`): `band` (several; one of
  the six groups: `robert-hunter`, `roadhog`, `comfort`, `dinosaurs`, `ad-hoc`, `guest-appearances`; a show with no band is Ad Hoc), `date` (a year, month, date or
  range), `on` (a month and day of any year), `place` (any public name;
  the shows of every place inside it), `who` (a band, by show or set, or a person, by
  `appearancesOf`), `song` (a title or a shown other name, folded like `foldName`; a counted play
  only; never a match spelling or an other name that is not shown, item 142, HSA-269) and `all=1`. By default the list holds the shows that count, the rule of the
  place and band pages; `all=1` adds canceled, spurious and studio shows. Filters combine with
  "and". Each group chip counts what it lists under the other filters. A text filter names the
  records it found, each linked. `listPublicShows`
  (`show-list.ts`) runs a fixed number of queries. Which shows the list holds is the show list
  module's job (`src/lib/data/shows/public-list.ts`, HSA-293): `filterShows` filters the show index
  in memory and counts nothing on its own. Only the plain index is indexed. **Period addresses (architecture Q2):** `/shows/1978`, `/shows/1978-05` and
  `/shows/1978-05-13` (`src/lib/shows/period.ts`); a show's slug is tried first (`resolve`), so the
  two never collide. `src/proxy.ts` rewrites a period to the internal route `/years/<period>`. The old
  `/1978`, `/1978-05`, `/1978-05-13` and `/years/<period>` answer with one 301 to the new address; a range
  or a path that starts with four digits but is no real period is a 404. `/shows?date=<period>` with
  no other filter goes to the period page; a range stays on the filtered list. A **year page is indexed**
  and in the sitemap; a **month or day list is `noindex, follow`** and out of the sitemap; a view with a
  band group chosen is not indexed. A show is in a period when its whole known date lies inside it (`liesWithin`, section 4): a show dated
  "1978" is in `/shows/1978`, not in `/shows/1978-05`. **Today's shows** (A2.7) are on the home page:
  the date in US Pacific time (`TODAY_TIME_ZONE`), at most ten cards and a link to `/shows?on=`. The
  home page text is a marked placeholder. The
  sitemap lists `/shows` and each year page. (test: `tests/db/public-show-list.test.ts`,
  `tests/e2e/public-show-list.spec.ts`, `src/lib/data/setlist/compact.test.ts`)

- **Guide, error and machine pages.** A guide page is a `GuidePage` record: its title and its text
  (`body`) through `PublicText` (`GuidePage` in `src/components/ui/guide-page.tsx`), at
  `/guides/<slug>`, or `/about` and `/credits`. With no public record, `/about` and `/credits` show
  their plain first text. "Shows that weren't" (`/shows-that-werent`, item 149, linked from the
  footer) lists the shows of `showsThatWereNot` with their notice and public notes
  (`listShowsThatWereNot`). The not-found page (`src/app/not-found.tsx`), the removed page
  (`/gone`) and the public error page share `ErrorBody` and show no record data. `robots.txt`
  disallows `/admin` and `/api/`; `next.config.ts` sends `X-Robots-Tag: noindex` on both. The
  public footer reads no session, so there is no "Admin" link in it. No public page, frame or
  footer imports a module that reaches the session (`@/lib/current-user`, `@/auth`, `next-auth`),
  directly or through other modules. The one exception is the show page's import of
  `src/lib/shows/sources-access.ts`, called for `?view=sources` only (HSA-419). Add no other
  (test: `src/app/(public)/no-session.test.ts`).

- **Work names** (item 142). A work has three kinds of name. `otherNames` lists all other names,
  shown or not. `shownOtherNames` is the "show on the page" switch: the names in it, which must
  also be in `otherNames`, are listed as "also known as". `matchSpellings` is private: typos,
  abbreviations and old spellings. `getPublicWork` (`src/lib/data/public/work.ts`) selects the
  title and the shown names only, never `matchSpellings`. The show list's `song` filter matches
  the title and the shown names only (test: `tests/db/public-show-list.test.ts`). The editor's
  suggestions, the picker, the admin works list and the agent's `search_records` also match other
  names and match spellings. A result shows the title, never a match spelling. The agent tools read and write
  both lists. A write is rejected when a shown name is not in `otherNames`, checked on the
  merged row. (test: `tests/db/work-names.test.ts`)

## 14. Internal links

The site links to everything it names, on the public pages and in the admin (HSA-186). If a page
names a record or shows a count of records, it links to it.

- **A record's name is a link to its page.** In the admin it opens the admin page. On the public
  site it opens the public page. (review: R10)
- **A count of records is a link to the list of those records.** The list is a page with the
  filter set. For example, the number of shows at a place opens the shows list filtered by that
  place, with the roll-up of section 4. (review: R10)
- **Plain text only where no page exists yet.** When the page arrives, the link follows. (review: R10)
- **Link text says what it opens** (WCAG 2.2, link purpose). A count link whose words are only
  "3 shows" adds a visually hidden phrase, for example ", open the list of shows here and inside".
  Links keep the styles of the design system (`LINK_CLASS`). (test: axe in the e2e tests; review: R10)
- **One helper gives every address.** `src/lib/record-links.ts` has `adminHref(type, id)`,
  `publicHref(type, slug)`, `recordAddress` and `showsListHref(filter)`. A page never writes a
  record address by hand. A type with no page gives `null`, and `RecordLink`
  (`src/components/admin/ui/components.tsx`) then shows plain text. A new page for a record type
  adds one line to the helper, and every page that names the record links to it.
  (unchecked: no kept test)
- **The shows list filters.** `/admin/shows` takes `place` (with roll-up; `direct=1` keeps only
  the shows attached to the place itself), `band` and `work` (shows with a segment of the work).
  The page names each filter and links to its record. (unchecked: no kept test)
- **Counts of plays count shows.** "Played in", "every time played" and similar counts count
  shows, not segments. A show with two segments of a work (a reprise, a medley that comes back to
  it, two fragments) counts once (user, 2026-11-27). `showsWithWork` in
  `src/lib/data/shows/list.ts` gives the one `where` that the count and the list share. (unchecked: no kept test)
- **The Changes page.** `src/lib/changes/readout-links.ts` finds the links of the readout: the
  record of a card, a field that names a record, and the heading of a group. A record that only a
  preview makes has no page, so it has no link until the changeset is applied. The plain-text
  preview of an agent never has links. (unchecked: no kept test)
- **Public pages today.** Shows, songs (works), places, bands and people have a public page. The show
  page links its neighbouring shows, its place, its band, each lineup name and each song with a page
  (Show and Details views); each setlist row has the
  anchor `#segment-<id>`, so a song page links the show at that song. A place page links its
  shows, its places inside and the places above it, and a count of shows links to the shows list
  on that page (`#shows-section`). A band or person page links its shows the same way. The show
  list (`/shows`) and the period pages link every show, place, band and song on a card, and each
  year or month heading links to its period page. `showsListHref` still points at the admin list.
  (test: the public browser specs, such as `tests/e2e/public-show.spec.ts`; review: R10)

## 15. The review checklist

An independent reviewer checks every pull request before it merges. The reviewer is a fresh agent
in a session, which did not write the change. It reads the diff, this file and the ticket, then
goes through the items below. Lint and tests are cheap tripwires; this review carries the weight
(the build and tests must already pass).

- Report each finding with the name of its item, for example "R1: the song list sorts names on
  its own".
- A rule above that names `review: R<n>` is checked here, under that item.
- Skip an item that the change does not touch. Say "no findings" for the rest.

**R1. One decision, one place** (principles 1 to 3). Each decision about the data (what counts,
what is public, what a record is called, the order, how a value reads) is made in its catalogue
module. Look for a rule written again in other words, not only a copied block: a filter on a
flag, a sort, a count, a phrase. A new shared module has its catalogue row. A module of one record
type imports nothing from another type's folder. No data read is cached across requests.

**R2. Shared before second use.** When a second part of the system needs a decision, this pull
request moves it to its shared home. A follow-up ticket is not enough.

**R3. Thin pages and components** (sections 2 and 7). Pages and routes call the data layer and
decide nothing. Components are server components unless a small leaf needs the browser. A client
component gets only the fields it shows, never a whole row. The admin has no JSON API. One
component has one job, and components export PascalCase names.

**R4. Input at the edge** (section 3). Zod checks every input at the edge, with a shared schema in
`src/lib/validation/` when a form and an action share it. IDs go through `parseId` or `idSchema`.
A bad ID in a path is a 404; in a body or form it is a 400.

**R5. One error shape and one wrapper** (sections 3 and 4). An expected failure throws `AppError`
with fixed, safe text. Only the data layer sees a Prisma error, and it maps the error to a code.
Every admin change goes through `defineAction` and the one save action. Every API route goes
through `defineRoute` and sets `Cache-Control`.

**R6. API versions** (section 2). A route for other programs is under `/api/v1/`. A change inside a
version only adds. A breaking change goes to a new version.

**R7. Stored values** (section 4). A partial date never gets a made-up month or day. A
three-state flag keeps `null` as "not known" and is edited with three options. Public code reads
a stored slug and never makes one.

**R8. Migrations and data** (section 6). The schema changes only through Prisma Migrate. A
migration on `main` is never edited. The cutover rules for renames and backfills are kept. No bulk
real data is in a migration, a seed, a test or a document; test data is invented.

**R9. Pages for every reader** (sections 7 and 8). The page works at phone width first. Keyboard
use, visible focus, labels, errors in words and nothing by colour alone hold beyond what axe
finds. A page makes a fixed number of queries, never one per row. A list of more than 200 rows
is cut into pages.

**R10. Links** (section 14). A record's name links to its page, and a count links to its list.
Plain text appears only where no page exists. Link text says what the link opens.

**R11. Sign-in and secrets** (section 10). The user is read only through `getCurrentUser`. Every
admin page, action and route checks a role. No secret, token or personal detail is in the
repository. The proxy config caches nothing but `/_next/static/`.

**R12. Agent tools** (section 11). The MCP server keeps one general edit tool. A task-specific tool
comes only when a job proves clumsy, and it adds no rule of its own.

**R13. Behaviour and tests.** The change does what its ticket asks, and nothing else. Each new rule
has a test that fails when the rule changes. A test that only repeats another test is removed.

**R14. Real data before merge.** When the change touches a data module or a page, the reviewer runs
these on a local copy of the real data, never in CI:

1. Take a snapshot of every count (times played per work, shows per place, band, person and year)
   before and after the change. Explain every difference in the pull request.
2. Time each page type against the budgets of the speed check.
3. Run the save-rule report and the leak scan.

**R15. The documents describe what exists** (principle 5). This file changes in the same pull
request as the rule it describes. Each new rule names its check. Planned work stays in Jira.
