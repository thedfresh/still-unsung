# Test map

This map names the one test that keeps each rule. A rule is a decision of the design: the data
layer (architecture sections 2.1 to 2.17), the write path (sections 3.1 to 3.8) and the leak test.
The maintainer approved the map on the pull request, with one change: the legacy import keeps every
test that encodes a reviewed decision (rows 3.7-j to 3.7-ak). Every test that is not in this map is
deleted in this pull request (the second step of the pruning work).

## How to read the map

- **Kept test** gives the file and the test name. The name is the text of the `it(...)` or
  `test(...)` call. A name with `${...}` or `%s` is a loop: every case of the loop stays.
- **Level** is the cheapest level that proves the rule: unit, then database (db), then browser
  (e2e).
- One test may keep more than one rule. Each rule has exactly one kept test.
- **"—"** in the kept test column means that no test proves the rule today. The pruning adds no
  test. Each such row is a gap to fill in other work.
- Fixtures, seeds and helpers stay only while a kept test uses them.

## Size

Lines are counted with `wc -l` on tracked files: test code is everything under `tests/` and every
`*.test.ts` and `*.test.tsx` file; app code is `src/` without generated files
(`src/lib/content-model.json`).

| | Test code | App code | Test ÷ app |
|---|---|---|---|
| Before (2026-12-03) | 20,820 | 28,029 | 0.74 |
| Goal | under 14,014 | | under 0.5 |
| After the deletions | 8,684 | 28,029 | 0.31 |

The deletions removed each test that is not in the map, with the helpers that only those tests used,
and every file that no kept test imports. Two seed helpers moved to `tests/support/seed-basics.ts`
so that the copy detector finds no new copy.

## 2.1 visibility

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.1-a | A segment is visible only when its own flag, its set and its show are public. | `tests/db/visibility.test.ts` → "makes a segment private through its own flag, its set or its show" | db |
| 2.1-b | A bill entry is visible only when its show is public. | `tests/db/visibility.test.ts` → "makes a bill entry private through its show or its own flag" | db |
| 2.1-c | A reference's target of any kind uses the same rule. | `tests/db/visibility.test.ts` → "answers for a reference's target of any kind with visibleEntityWhere" | db |
| 2.1-d | An admin sees every record. | `tests/db/visibility.test.ts` → "gives the admin every record" | db |
| 2.1-e | The Prisma form and the raw SQL form of the rule give the same records. | `tests/db/visibility.test.ts` → "gives the same records for ${kind} in Prisma and in raw SQL" | db |
| 2.1-f | Visibility is worked out at read: no view or function in the database holds it. | `tests/db/visibility.test.ts` → "leaves no visibility view or function in the database" | db |
| 2.1-g | A private segment, or a segment in a private set, counts nowhere. | `tests/db/agreement.test.ts` → "a private segment, and a segment in a private set count nowhere: song page, show list filter, show pages" | db |
| 2.1-h | A venue inside a private place is private. | — | |
| 2.1-i | A note is visible when its own flag is on and one public record holds it. | — | |

## 2.2 privacy

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.2-a | **The leak test.** No private record and no `PRIVATE` field reaches a public page. This includes the never-public fields: old-site data, match spellings, a person's email, citation excerpts. | `tests/db/realistic-archive.test.ts` → "shows no private record and no private field on any page" | db |
| 2.2-b | The private-field list holds every field that the schema marks `PRIVATE`. The leak test reads this list. | `src/lib/visibility/private-fields.test.ts` → "holds every field the schema marks PRIVATE (run `npm run db:content-model` after a schema change)" | unit |
| 2.2-c | The public read layer never selects a private field; flag-gated text is read in one reader only. | `src/lib/visibility/private-fields.test.ts` → "never selects a private field, and selects flag-gated text in one reader only" | unit |
| 2.2-d | Words as heard show only when the segment's "words public" switch is on. | `tests/db/public-show.test.ts` → "prints words as heard only for a segment whose words are public" | db |
| 2.2-e | Version wording and rendition words never show unless the switch allows them. | `tests/db/public-show.test.ts` → "leaves no private text in the result: not the usual wording, a rendition's words, words as heard or a private target" | db |
| 2.2-f | A note body shows only when the note is public. | `tests/db/public-places.test.ts` → "gives the date range of the place and a public note on a name, never a private one" | db |
| 2.2-g | Source content shows only when the source has a known license. | — | |

## 2.3 order

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.3-a | One order of shows: date (a missing part first), time whatever its certainty (24:00 last on its date), order on the date, then ID. No label rank. | `tests/db/show-order.test.ts` → "is the order of the comparator, whatever order the rows arrive in" | db |
| 2.3-b | The SQL form of the show order agrees with the comparator. | `tests/db/show-order.test.ts` → "is the order of the SQL form, which agrees with the comparator" | db |
| 2.3-c | The show index holds every show in order, with previous and next. | `tests/db/show-order.test.ts` → "is the order of the show index, with each show's place, previous and next" | db |
| 2.3-d | Segments in a show go by set position, then sort key (byte order). | `tests/db/counting.test.ts` → "the show page's numbers follow the sort keys, not the IDs" | db |
| 2.3-e | A new sort key falls between its neighbours, however many inserts. | `src/lib/sort-key.test.ts` → "keeps order over many inserts at random positions" | unit |
| 2.3-f | Names sort past a leading "The", "A" or "An". | `src/lib/order/names.test.ts` → "drops a leading The, A or An" | unit |
| 2.3-g | The SQL name sort agrees with the code. | `tests/db/show-order.test.ts` → "agrees with sortName in code" | db |
| 2.3-h | People sort by last name. | `src/lib/people/person-list.test.ts` → "puts the last name first, and keeps a name with no parts whole" | unit |
| 2.3-i | A partial date lies within a range only when all of it is inside: a year-only show is in its year, not in a month. | `src/lib/order/date-range.test.ts` → "puts a year-only show in its year, not in a month of it" | unit |
| 2.3-j | Member dates cover a show when the spans may overlap. | `src/lib/order/date-range.test.ts` → "lets a member from May 1978 cover a show dated 1978 only" | unit |
| 2.3-k | The SQL date-range form agrees with the code. | `tests/db/show-order.test.ts` → "keeps the same shows as liesWithin, for every range" | db |
| 2.3-l | The show order in descending order is the exact reverse. | `tests/db/show-order.test.ts` → "gives the exact reverse in descending order, from the comparator and from orderedShowIds" | db |

## 2.4 wording

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.4-a | A partial date reads with only what is known. | `src/lib/data/wording/shows.test.ts` → "writes a partial date with only what is known" | unit |
| 2.4-b | The ISO date gives only the sure parts, or nothing. | `src/lib/data/wording/shows.test.ts` → "gives no ISO value for a date that is not confirmed, and says so in words" | unit |
| 2.4-c | A time reads as the confirmed time, else the label; 24:00 reads "midnight" and stays on its own date. | `src/lib/data/wording/times.test.ts` → "prints a time only when it is confirmed, 24:00 as midnight on its own date, and otherwise the label" | unit |
| 2.4-d | Extent and cut marks read as words: partial, cuts, gaps, doubt. | `src/lib/shows/setlist.test.ts` → "says partial, cuts, gaps, doubt that it was played, who sang and the guests" | unit |
| 2.4-e | Counts read in words: an aborted song, one song, more than three fragments. | `src/lib/data/setlist/numbers.test.ts` → "names an aborted song, says one song, and gives more than three fragments as a number" | unit |
| 2.4-f | The page summary is built from data, never typed. | `src/lib/data/wording/shows.test.ts` → "names the performer, the place and the date, and says it is the archive's record" | unit |
| 2.4-g | A show's status reads one way: canceled, spurious, Hunter absent. | `src/lib/data/wording/shows.test.ts` → "marks a canceled, a spurious and a Hunter-absent show, and no other" | unit |
| 2.4-h | A passage reads by its words, never by its code. | `src/lib/data/wording/passages.test.ts` → "never shows a code: the shown wording first, else the role and number" | unit |
| 2.4-i | A credit adds "credited as" where the printed credit differs (item 67). | `src/lib/data/wording/songs.test.ts` → "adds 'credited as' where the printed credit differs" | unit |
| 2.4-j | The show page says the show type, Hunter's part and a set's incomplete reason only when they are not the usual, and the Hunter-absent line one way. | `src/lib/data/wording/shows.test.ts` → "say the show type, Hunter's part and an incomplete setlist only when they are not the usual" | unit |
| 2.4-k | The show read loads the show type, Hunter's part and each set's incomplete reason, and the Show view numbers its songs. | `tests/db/public-show.test.ts` → "loads the show type, Hunter's part and why a set is incomplete, and numbers the songs" | db |

## 2.5 labels

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.5-a | The place line starts with the name the show used, then the places above it (item 81). | `src/lib/data/labels/labels.test.ts` → "names the place the show used, then the places above it" | unit |
| 2.5-b | The place line leaves out a town already named (item 136). | `src/lib/data/labels/labels.test.ts` → "leaves out a town already named in an earlier part (item 136)" | unit |
| 2.5-c | A show's title is its performer and its place line. | `src/lib/data/labels/labels.test.ts` → "titles a show with its performer and place line" | unit |
| 2.5-d | An event label adds the year of the show (item 147). | `src/lib/data/labels/labels.test.ts` → "adds the year of the show to the event name" | unit |
| 2.5-e | A card has a label and no path for a private record or one with no page (item 47). | `src/lib/data/labels/labels.test.ts` → "gives a label and no path for a record with no slug, no page or no public name" | unit |
| 2.5-f | Band groups: Hunter's four named bands by band, other Hunter bands Ad Hoc, the rest Guest Appearances (Q9). | `src/lib/band-group.test.ts` → "puts a band that is not Hunter's in Guest Appearances, even with a known slug" | unit |
| 2.5-g | In search tools and song lists, a shared title adds the writers or "traditional". | `tests/db/same-title.test.ts` → "adds the writers in credit order, each once, to works that share a title" | db |
| 2.5-h | A setlist and a record page keep the plain title. | `tests/db/same-title.test.ts` → "still shows the plain title" | db |
| 2.5-i | A show label: the date, plus the time or label when the date has more than one show. | — | |
| 2.5-j | A set label: nothing for a show's one main set (item 97). | — | |
| 2.5-k | A segment label: the title, "unknown song", or "Robert Hunter, between songs". | — | |
| 2.5-l | The bill sentence: "Opened for …. Also on the bill: …" (item 124d). | — | |
| 2.5-m | Every show line has the town: three shows at venues in one town give three lines with the town; a town in the venue name is left out. | `src/lib/data/labels/labels.test.ts` → "gives three shows at venues in one town three lines with the town, and leaves out a town already in the name" | unit |
| 2.5-n | A show card and a song row carry the place line "Venue, Town, ST", each part linked. | `tests/db/venue-lines.test.ts` → "gives a show card and a song row the venue, the town and the region, each part linked" | db |
| 2.5-o | On a show line, a private town is skipped and its region shows. | `tests/db/venue-lines.test.ts` → "skips a private town and shows its region" | db |
| 2.5-p | The place lines of a list come from one read of the place tree, never one query per show. | `tests/db/venue-lines.test.ts` → "reads the place tree once for a list, never once per show" | db |
| 2.5-q | A year list and a song page show "Venue, Town, ST" at 1440 and 390 px, with axe and no sideways scroll. | `tests/e2e/venue-lines.spec.ts` → "a year list and a song page show the venue, the town and the region" | e2e |
| 2.5-r | A certainty follows the venue in the place line's text, so a screen reader hears "Hall (probable), Town, ST". | `src/lib/data/wording/shows.test.ts` → "puts the certainty after the venue only, so a screen reader hears 'Hall (probable), Town, ST'" | unit |

## 2.6 addresses

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.6-a | A path is built in one place, from the slug. | `src/lib/data/addresses/paths.test.ts` → "builds the path of each family from the slug" | unit |
| 2.6-b | The absolute address comes from the one site-origin setting. | `src/lib/data/addresses/paths.test.ts` → "joins the origin and the path" | unit |
| 2.6-c | Every old address answers with one 301 to the address today, after any number of renames. | `tests/db/addresses.test.ts` → "forwards the first address of a record renamed twice in one hop" | db |
| 2.6-d | An address of a deleted record answers 410. | `tests/db/addresses.test.ts` → "gives 410 for a deleted record" | db |
| 2.6-e | An old address never forwards to a private record. | `tests/db/addresses.test.ts` → "does not forward to a private record" | db |
| 2.6-f | Under `/shows/`, a show's slug wins over a date range. | `tests/db/addresses.test.ts` → "answers a show with that slug before the range" | db |
| 2.6-g | Under `/shows/`, a day, a month and a year give their ranges. | `tests/db/addresses.test.ts` → "resolves a day, a month and a year to their ranges" | db |
| 2.6-h | A show's slug is its date, with the label where the date has more than one show. | `src/lib/data/addresses/slugs.test.ts` → "is the date, with the label when there is one" | unit |
| 2.6-i | An unknown date part reads `xx`. | `src/lib/data/addresses/slugs.test.ts` → "writes an unknown date part as xx" | unit |
| 2.6-j | Another band's show with the same date and label adds the band's slug. | `src/lib/data/addresses/slugs.test.ts` → "adds the band when the date and label are taken" | unit |
| 2.6-k | A Robert Hunter show never takes a band suffix. | `src/lib/data/addresses/slugs.test.ts` → "rule 1: a Robert Hunter show never takes a band suffix, and holds the plain slug whatever the order" | unit |
| 2.6-l | Shows still tied add the city and state where the cities differ. | `src/lib/data/addresses/slugs.test.ts` → "rule 2: shows still tied add the city and state where the cities differ" | unit |
| 2.6-m | Else they add the venue. | `src/lib/data/addresses/slugs.test.ts` → "rule 3: else the venue's slug" | unit |
| 2.6-n | Only shows at the same venue add `-2`, then `-3`. | `src/lib/data/addresses/slugs.test.ts` → "rule 4: only shows at the same venue still tied add -2, then -3" | unit |
| 2.6-o | Nothing else goes in a show's slug. | `src/lib/data/addresses/slugs.test.ts` → "takes nothing else: no event kind, no old ending" | unit |
| 2.6-p | Every other record's slug follows its name. | `src/lib/data/addresses/slugs.test.ts` → "follows its name, with -2 for a tie" | unit |
| 2.6-q | Every record kind with a page has a slug from its first save. | `src/lib/data/addresses/slugs.test.ts` → "covers the record types with a page, except guide pages" | unit |
| 2.6-r | A slug is never typed by hand. | `tests/db/slugs.test.ts` → "is refused for the admin and for an agent" | db |
| 2.6-s | The review shows the new slug and the old address it leaves behind. | `tests/db/slugs.test.ts` → "shows the new address and the old one in the review" | db |
| 2.6-t | A path in `Address` is never given to another record as its slug. | `tests/db/slugs.test.ts` → "never takes an old address of another record" | db |
| 2.6-u | A merge points the loser's addresses at the survivor. | — | |
| 2.6-v | The old numeric show address (`/shows/<old id>`) answers one 301 to the show; a number that is also a year stays the year. | `tests/db/addresses.test.ts` → "forwards the old numeric show address to the show, and keeps a number that is a year a year" | db |
| 2.6-w | The bare old indexes answer one 301 to their lists; `/beta` answers 301 to home; `/design` answers 410. | `tests/db/addresses.test.ts` → "sends each bare old index to its list with one 301, /beta home with a 301, and /design gone" | db |
| 2.6-x | A public guide page answers at `/guides/<slug>`; the about and credits pages have their fixed address at the root; a private guide page is not found. | `tests/db/addresses.test.ts` → "answers a public guide page at its address, sends about to its fixed address, and hides a private page" | db |

## 2.7 places

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.7-a | The chain of a place, from the outermost to the nearest. | `tests/db/public-places.test.ts` → "gives the chain from the outermost place to the nearest" | db |
| 2.7-b | Counts roll up the tree: a venue, and the town, region and country around it. | `tests/db/public-places.test.ts` → "counts a venue's counted shows, and a town, region and country the shows inside them" | db |
| 2.7-c | A place's names in order, each with its first and last show (item 81). | `tests/db/public-places.test.ts` → "gives each name's count, first and last show; a show with no name of its own uses the latest" | db |
| 2.7-e | The pure walks: the chain nearest first, everything inside a place, and the walk stops at a loop. | `src/lib/places/tree.test.ts` → "gives the chain nearest first, everything inside a place, and stops at a loop" | unit |
| 2.7-f | The roll-up adds a place's shows to every place above it, once each, also through a loop. | `src/lib/places/tree.test.ts` → "rolls the counts up: a place counts its own shows and the shows of every place inside it" | unit |
| 2.7-g | One tree: admin and public counts differ only by the counting rule, on the admin record page and the public place page too. | `tests/db/agreement.test.ts` → "admin and public counts differ only by the counting rule: the canceled show at the venue" | db |
| 2.7-h | A town page lists both its venues and every show at them and at the town, as show cards with the venue line and the song count (P13). | `tests/db/public-places.test.ts` → "lists both venues of an invented town, and every show at them and at the town, as cards" | db |
| 2.7-i | A place's town and region line: the places above it, nearest first, no country next to a region (P13). | `tests/db/public-places.test.ts` → "gives the town and region line under the name, nearest first, with no country next to a region" | db |
| 2.7-j | A place page and a band page read a fixed number of queries, whatever the number of shows (P13, HSA-316). | `tests/db/public-places.test.ts`, `tests/db/public-bands.test.ts` → "reads a fixed number of queries, whatever the number of shows" | db |
| 2.7-k | A band page lists its members, and its shows as cards grouped by year; years active from the first and last show (P13). | `tests/db/public-bands.test.ts` → "lists an invented band's members and its shows as cards, grouped by year"; `src/lib/data/wording/lists.test.ts` → "give a span, one year, or nothing" | db, unit |
| 2.7-l | The song count in a table cell: the songs, then the fragments, by the counting rules (P13). | `src/lib/data/wording/lists.test.ts` → "gives the songs, then the fragments, by the counting rules" | unit |

| 2.7-d | A place list, and the place tree, hold only places with counted shows; a place with none still has its page. | `tests/db/bill-lines.test.ts` → "lists a place only when shows were counted at it or inside it, at every level of the tree" | db |

## 2.7a bills (HSA-307)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.7a-a | A bill line counts the shows where the act and Hunter's act shared a bill, and those where he opened for the act. | `src/lib/bills/lines.test.ts` → "counts a shared bill, and the shows where Hunter opened for the act" | unit |
| 2.7a-b | Only counted shows give a bill line, for a band and for a person. | `tests/db/bill-lines.test.ts` → "counts the shows that shared a bill with Hunter's act, and those where he opened for the act" | db |
| 2.7a-c | A band list leaves out a band with no show, and lists an act that only shared a bill apart. | `tests/db/bill-lines.test.ts` → "leaves a band with no show out of the band list, and puts an act on a bill in its own group" | db |
| 2.7a-d | The people list holds Robert Hunter and anyone with a show or a credit, and nobody else. | `tests/db/bill-lines.test.ts` → "includes Robert Hunter and a credited person, and leaves out a person with neither a show nor a credit" | db |
| 2.7a-e | A band member's certainty comes from the lineup entry. | `tests/db/bill-lines.test.ts` → "reads the member's certainty from the lineup entry" | db |
| 2.7a-f | A show's own bill line: the acts Hunter opened for, then the others, in bill order; no private act (HSA-385). | `src/lib/bills/lines.test.ts` → "splits the acts Hunter opened for from the others, in bill order" | unit |

## 2.8 membership

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.8-a | A member plays the shows inside the member dates, and not outside them. | `src/lib/membership/lineup.test.ts` → "is in for a member on the date and out for one off the dates" | unit |
| 2.8-b | Hunter plays every show of his own band; only an absent entry takes him out. | `src/lib/membership/lineup.test.ts` → "keeps Hunter in his own band's show and takes him out only by an absent entry" | unit |
| 2.8-c | The most specific entry wins: segment, set, show, then the band (item 84). | `src/lib/membership/lineup.test.ts` → "lets the most specific entry win: segment, set, show, then the band" | unit |
| 2.8-d | A set with its own band takes its lineup from that band. | `tests/db/membership.test.ts` → "takes the lineup from the set's own band, not the show's" | db |
| 2.8-e | "Guest" is derived: an entry on a show is a guest unless the person is in the band. | `src/lib/people/appearances.test.ts` → "makes an entry on a show a guest, or a member when the person is in the band" | unit |
| 2.8-f | An entry can override member or guest by hand. | `src/lib/people/appearances.test.ts` → "lets the hand override decide" | unit |
| 2.8-g | Lead singer: the segment's own vocal entries win. | `src/lib/membership/singers.test.ts` → "lets the vocal entries win over the default singer" | unit |
| 2.8-h | Lead singer: then the work's default singer, when that person is in the lineup. | `src/lib/membership/singers.test.ts` → "names the default singer when that person is in the lineup" | unit |
| 2.8-i | Lead singer: otherwise Hunter. | `src/lib/membership/singers.test.ts` → "falls back to Hunter when the default singer is not in the lineup" | unit |
| 2.8-j | A band's members, with dates, instruments and "sings"; never a private person. | `tests/db/public-bands.test.ts` → "lists the public members with their dates, instruments and the sings flag, and leaves out a private person" | db |
| 2.8-l | The band's members on a date: the rows whose dates cover it, Hunter at his own band, never an absent row. One function for the public show page and the show editor (HSA-233). | `src/lib/membership/members.test.ts` → "keeps the band's members whose dates cover the show, and drops the others" | unit |
| 2.8-m | An entry's role: absent, else the hand override, else member or guest by the band's members (HSA-233). | `src/lib/membership/members.test.ts` → "lets the hand override decide, then the members" | unit |
| 2.8-n | One shared set of edits for a lineup entry with its instruments, for the band editor and the show draft (HSA-233). | `src/lib/records/lineup-entry-edits.test.ts` → "updates only the changed columns and the instruments that differ" | unit |
| 2.8-o | The person page's appearances table: each row has the person's part (member or guest, with the certainty), the instruments and the songs sung at that show, from the "sang at" read (P12, HSA-388). | `tests/db/public-bands.test.ts` → "puts a guest's instruments and the one song the guest sang on that show's row, and a member's song on the member's row" | db |
| 2.8-p | The person page reads in a fixed number of queries; the songs on each row add none (P12, HSA-388). | `tests/db/public-bands.test.ts` → "reads the person page in a fixed number of queries, whatever the number of rows" | db |
| 2.8-q | The person page's words: a part on a row ("Guest, possible"), the instruments, the bands and the roles (P12, HSA-388). | `src/lib/data/wording/people.test.ts` → "words a part on an appearances row, with the certainty after it", "words the instruments, the bands and the roles as plain words" | unit |

| 2.8-k | The song list lists only played songs; its filters find who wrote a song (Hunter alone, with others, others, traditional), who sang it and who performed it. | `tests/db/song-list-filters.test.ts` → "lists only songs that were played, and filters by who wrote, who sang and who performed them" | db |

## 2.9 records

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.9-a | A private record answers "not found", exactly as a missing one. | `tests/db/realistic-archive.test.ts` → "answers a private record as missing" | db |
| 2.9-b | A record reads only the fields the viewer may see. | The leak test (2.2-a) | db |
| 2.9-c | An agent reads a record with its parts in order. | `tests/db/agent-changes.test.ts` → "reads a show with its sets and segments in order" | db |

## 2.10 setlist

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.10-a | A set is a flat list of segments, joined by "runs into" or "stops" (item 148). | `tests/db/setlist.test.ts` → "gives a 35-segment show as 35 flat rows, with an alternating pair as one joined run" | db |
| 2.10-b | Every view reads the same rows; no view has rules of its own. | `tests/db/setlist.test.ts` → "reads the same rows as the show page" | db |
| 2.10-c | A join carries across a private segment that also runs on. | `src/lib/shows/join-chain.test.ts` → "carries a segue across a dropped item that also runs on" | unit |
| 2.10-d | Runs are the stretches of joined segments. | `src/lib/data/setlist/runs.test.ts` → "cuts a flat list at each row that stops" | unit |
| 2.10-e | The compact setlist gives each song once per run, segues marked. | `src/lib/data/setlist/compact.test.ts` → "shows a woven run once per song, joined side by side" | unit |
| 2.10-f | The compact setlist folds fragments into one note and leaves talk, recordings and soundchecks out. | `src/lib/data/setlist/compact.test.ts` → "names fragments after the line and leaves talk, recordings and soundchecks out" | unit |
| 2.10-g | A split song has one number; its later segments say "continued". | `src/lib/data/setlist/numbers.test.ts` → "gives a split song one number: its later parts say continued" | unit |
| 2.10-h | A fragment or an aborted segment gets no number. | `src/lib/data/setlist/numbers.test.ts` → "gives fragments and aborted segments no number, and marks them" | unit |
| 2.10-i | Only the counting module's counted plays take a number. | `src/lib/data/setlist/numbers.test.ts` → "numbers only the counting module's counted plays: never a soundcheck or an uncounted segment" | unit |
| 2.10-j | Certainty is marked in the title, never only in a footnote. | `src/lib/shows/setlist.test.ts` → "marks certainty in the title, never only in a footnote" | unit |
| 2.10-k | The Compact setlist has no footnote numbers: a song's notes stay off its item and are in the Complete view (HSA-382). | `src/lib/shows/setlist.test.ts` → "has no footnote numbers: a song's notes stay off the Compact item (HSA-382)" | unit |
| 2.10-l | The Details level adds versions, variants, quotes, motifs and scoped vocals. | `src/lib/shows/details.test.ts` → "shows the version and variants when not the usual ones, quotes, motifs and scoped vocals" | unit |
| 2.10-m | The Details level names the passages sung by their words, with repeats, additions and omissions. | `src/lib/shows/details.test.ts` → "names each passage by its opening words, marks a repeat, an addition and a passage left out" | unit |
| 2.10-n | The reading view: an improvised piece's stretches in order, each woven song as one line. | `src/lib/shows/details.test.ts` → "runs the stretches in order with their delivery, woven songs as opening lines, motifs and notes" | unit |
| 2.10-o | The Sources level gives every claim with a citation its footnote, in reading order. | `src/lib/shows/sources.test.ts` → "gives every claim with a citation its footnote, in reading order, and none to a claim without" | unit |
| 2.10-p | A song Hunter sat out keeps its place in grey with the footnote "Hunter did not perform on this song."; a set he sat out greys every row with no footnote per row (item 153). | `src/lib/shows/setlist.test.ts` → "keeps the song in its place, greyed, with the footnote in place of 'Without Robert Hunter'", "greys every row of a set Hunter sat out; another absent member keeps the old note and no grey"; `src/lib/shows/details.test.ts` → "greys a song he sat out and gives it the footnote; in a set he sat out, every row is grey and none repeats it" | unit |
| 2.10-q | On the page, the grey rows of a song and a set Hunter sat out, and the footnote, pass axe (item 153). | `tests/e2e/public-show.spec.ts` → "a song Hunter sat out stays in its place in grey with its footnote; a set he sat out is grey with no footnote per row; axe is clean (HSA-400)" | e2e |

## 2.11 counting

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.11-a | A counted show: a show type that counts, a status of "took place", visible. A studio session, a spurious show and a private show never count. | `tests/db/counting.test.ts` → "a studio session, a spurious show and a private show count nowhere; a show at a private venue counts for the band" | db |
| 2.11-b | A show of unknown status never counts (Q5). | `tests/db/counting.test.ts` → "a show of unknown status never counts" | db |
| 2.11-c | A show that Hunter missed stays public and counts in no stat (item 127). | `tests/db/counting.test.ts` → "a show Hunter missed is public and counts in no stat" | db |
| 2.11-d | Every delivery counts except "recording played" (item 107). | `src/lib/counting/delivery.test.ts` → "counts every delivery except a recording played" | unit |
| 2.11-e | A song recited whole counts; a probable play counts (item 126). | `tests/db/counting.test.ts` → "a song recited whole counts; a probable play counts" | db |
| 2.11-f | Segments that Hunter sat out stop counting; the show still counts (item 125). | `tests/db/counting.test.ts` → "Hunter absent from a segment or a set: those segments stop counting; the show and its other songs still count" | db |
| 2.11-g | A work kind that is not ticked (a poem) counts on its own page only, with no gap (item 146). | `tests/db/counting.test.ts` → "a poem's own page counts its reading; it is not a song play and sets no gap" | db |
| 2.11-h | Played and heard marks of each segment. | `tests/db/counting.test.ts` → "says which segments are counted plays and which are only heard" | db |
| 2.11-i | A public quote in a counting set is heard; a private quote or one in a soundcheck is not. | `tests/db/counting.test.ts` → "a public quote in a counting set is heard; a private quote and a quote in a soundcheck set are not" | db |
| 2.11-j | Times played: once per show; partials count; fragments, soundchecks, private shows and recordings played do not (item 80). | `tests/db/public-songs.test.ts` → "counts once per show; partials count; fragments, soundchecks, private shows and records on air do not" | db |
| 2.11-t | The song page lists every instance by date: a fragment between two counted plays has no gap, and the next counted play ignores it. | `tests/db/public-songs.test.ts` → "lists every instance by date: a fragment between two counted plays has no gap, and the next counted play ignores it" | db |
| 2.11-v | The song page sorts by date, band or gap, each way; rows with no gap or no band come last. | `src/lib/works/performance-order.test.ts` → "sorts by gap both ways, rows with no gap last either way"; `tests/e2e/public-songs.spec.ts` → "the Date, Band and Gap headings sort; a second click reverses; a row that does not count has no gap" | unit, e2e |
| 2.11-u | The play summary gives the layers, the debut and "first heard as a fragment". | `src/lib/data/wording/songs.test.ts` → "gives the layers, the debut, and a first heard line when the song was heard before it was played" | unit |
| 2.11-k | Debut, last play and gap; the first heard. | `src/lib/counting/play-marks.test.ts` → "finds the gap, the debut, the last play and the first heard" | unit |
| 2.11-l | A fragment gets no gap and does not change the next gap. | `src/lib/counting/play-marks.test.ts` → "gives a fragment no gap and lets it leave the next gap alone" | unit |
| 2.11-m | A gap counts only counted shows with a play: a show with no setlist adds nothing. | `tests/db/counting.test.ts` → "a gap ignores a show with no setlist, a show with only talk and a show with only a fragment" | db |
| 2.11-n | A work's summary comes from the same rows as its plays. | `tests/db/counting.test.ts` → "a work's summary comes from the same rows as its plays" | db |
| 2.11-o | A private work is in no public count. | `tests/db/counting.test.ts` → "a private work is in no public count" | db |
| 2.11-p | One count gives one answer on every page: song list and song page agree. | `tests/db/agreement.test.ts` → "the song list: the same times played, first and last as the song page" | db |
| 2.11-q | Shows by a band: a show counts once, under its own band. A set by another band gives that band no count; the band lists the show apart. | `tests/db/public-bands.test.ts:41` → "counts a show once, under its own band; a band that only played a set lists it apart (HSA-425)" | db |
| 2.11-q2 | The band counts sum to the counted shows that have a public band. | `tests/db/public-bands.test.ts:55` → "gives a show with a set by another band to its own band only; the band counts add up to the counted shows" | db |
| 2.11-q3 | A band that only played sets at other bands' shows is not on the band list; its page works and lists those shows apart. | `tests/db/public-bands.test.ts` → "keeps a band that only played sets off the band list; its page still lists those shows apart" | db |
| 2.11-r | Shows with a person: from the band's lineup on the date, less the shows the person missed. | `tests/db/public-bands.test.ts` → "counts a member from the band's lineup on the show's date, and drops a show where the member was absent" | db |
| 2.11-s | Show stats: the firsts, the comebacks (a gap of 50 or more), the onlys and the finals, grouped from the counting module's marks; a once-played song is in the onlys only. | `tests/db/show-stats.test.ts` → "marks each play only, first or final, and the Stats lists group them: a once-played song is in onlys only" | db |
| 2.11-z1 | The mark of a play: a song played once is only, never first or final. | `src/lib/counting/play-marks.test.ts` → "marks a song played once as only, never first or final" | unit |
| 2.11-z2 | A song played twice is first, then final; a play between them has no mark. | `src/lib/counting/play-marks.test.ts` → "marks a song played twice first, then final, and a play between them with no mark" | unit |
| 2.11-z3 | A fragment never moves the marks. | `src/lib/counting/play-marks.test.ts` → "never lets a fragment move the marks" | unit |
| 2.11-z4 | A final play after a gap of 50 or more is also a comeback; an only play never is. | `src/lib/counting/play-marks.test.ts` → "marks a final play after a gap of 50 or more as a comeback too; an only play is never one" | unit |
| 2.11-z5 | The show page and the song page give the same mark. | `tests/db/agreement.test.ts` → "the show page and the song page give the same mark: only, first or final (HSA-378)" | db |
| 2.11-z6 | The longest gap of a song: the largest gap of a counted play, with the show of the play that ends it; the earliest wins a tie; none with fewer than two plays. | `src/lib/counting/play-marks.test.ts` → "finds the longest gap and the show that ends it; the earliest wins a tie" | unit |
| 2.11-z7 | The song page's table marks a song played once as Only and gives it no longest gap; a song with a gap gets the right longest gap (P10). | `tests/db/public-songs.test.ts` → "marks a song played once as Only, never First or Final, and gives it no longest gap", "gives the longest gap and the show that ends it, marks the first and the final play, and names each row's set" | db |
| 2.11-z8 | Every count leaves out a show, a set and a segment Hunter sat out: the show list, its year count and song filter, every time played, the song list and the show page's marks (items 125, 127). | `tests/db/counting.test.ts` → "the show list, its year count and its song filter leave them out", "every time played, the song list and the show page's marks leave them out", "a private absent entry greys the row on the page and keeps it out of the counts", "a private absent entry on a set greys its rows, keeps the footnotes and greys the cards", "a show card leaves out a song and a set Hunter sat out, for a page of shows" | db |
| 2.11-x | The Details view: each counted song has its gap on its first segment, "First known performance" for a debut; a split song's later segment, a fragment, a quote, a soundcheck row and a canceled show have none. | `tests/db/show-stats.test.ts` | db |
| 2.11-y | The Details gap equals the song page's gap for the same show and work. | `tests/db/agreement.test.ts` → "the Details view: the gap of a song at a show equals the song page's gap" | db |
| 2.11-w | "Shows that weren't" (item 149): every public canceled, spurious and Hunter-absent show, in the show order, with its public notes; never a show of unknown status, a studio session, a private show or a show he sat out one set of. | `tests/db/shows-that-werent.test.ts` → "lists every public canceled, spurious and Hunter-absent show in the show order, with its public notes, and no other show" | db |

## 2.12 shows

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.12-a | The show list is the counted public shows, in the one order. | `tests/db/public-show-list.test.ts` → "lists the counted public shows in date order, a year-only date first" | db |
| 2.12-b | Each card has its compact setlist. | `tests/db/public-show-list.test.ts` → "gives each show its compact setlist: once per run, fragments apart, private titles hidden" | db |
| 2.12-c | Shows that do not count come only on request, with their status. | `tests/db/public-show-list.test.ts` → "adds the shows that do not count on request, with their status" | db |
| 2.12-d | Filter by band group: every band in the group, by the show's own band (Q9a, HSA-414). | `tests/db/public-show-list.test.ts` → "filters by band group: every band in the group, by the show's own band (design 2.12, Q9a)" | db |
| 2.12-e | Filter by date, month, year, range and day of the year (on this day). | `tests/db/public-show-list.test.ts` → "filters by date, month, year, range and day of the year (A2.3, A2.7)" | db |
| 2.12-f | Filter by place, with every place inside it. | `tests/db/public-show-list.test.ts` → "filters by place, with every place inside it (A2.4)" | db |
| 2.12-g | Filter by band or person, as a member or a guest. | `tests/db/public-show-list.test.ts` → "filters by band or person, as a member or a guest (A2.5)" | db |
| 2.12-h | Filter by song: a fragment is not a play. | `tests/db/public-show-list.test.ts` → "filters by song, by title or shown other name; a fragment is not a play (A2.6)" | db |
| 2.12-i | A show with no band is in the Ad Hoc group, as its theme is. | `tests/db/public-show-list.test.ts` → "lists a show with no band under Ad Hoc, as its theme is" | db |
| 2.12-j | The shows index counts each year as its page lists it, for a chosen group. | `tests/db/public-show-list.test.ts` → "gives the shows index each year with its count, matching the year page, for a chosen group" | db |
| 2.12-i | The other shows with the same event name (item 147). | `tests/db/same-event.test.ts` → "lists the other visible shows of the name in the same year, and in other years, in the show order" | db |
| 2.12-j | A show with no event name, or a private show, has no other shows of its event. | `tests/db/same-event.test.ts` → "gives nothing for a show with no event name or a private show" | db |
| 2.12-k | A year list's card carries its bill line (with certainty, never its own band), the incomplete reason, the first line of its public note and its song count; a private act or note never shows (HSA-385). | `tests/db/year-timeline.test.ts` → "gives the incomplete reason, the first line of the public note, cut short, and the count"; `src/lib/bills/lines.test.ts` → "leaves out the show's own band, as a guest appearance's card is that band's" | db, unit |
| 2.12-l | The cards of a list read in a fixed number of queries; the shows with their bill and note are one query. | `tests/db/year-timeline.test.ts` → "reads the cards in a fixed number of queries, whatever the number of shows" | db |
| 2.12-m | The year strip marks the year on view and opens scrolled to it; at 390 px only the strip scrolls sideways. | `tests/e2e/public-year-timeline.spec.ts` → "the year strip marks the year; month headings and cards carry the bill, the note and the incomplete reason"; "at 390 px nothing scrolls sideways but the year strip; axe passes at both widths" | e2e |
| 2.12-n | The homepage's On this day lists the shows on today's month and day in any year (HSA-387). | `tests/db/home.test.ts` → "lists an invented show on today's month and day" | db |
| 2.12-o | Recently added lists only the shows an applied change created after the import, newest first; never an imported show, a show the import's own changes made, an undone creation, or an imported show whose delete was undone (HSA-387). | `tests/db/home.test.ts` → "is empty when every show came in with the import"; "lists a show an applied change created after the import, newest first; never an imported show or an undone creation"; "does not list an imported show whose delete was undone" | db |
| 2.12-p | The homepage reads in a fixed number of queries. | `tests/db/home.test.ts` → "reads the whole homepage in a fixed number of queries" | db |
| 2.12-q | The homepage has no Recently added section without such shows, the photo has alt text, and axe passes with no sideways scroll at both widths. | `tests/e2e/public-home.spec.ts` → "the wordmark, one search box and the photo with alt text; On this day lists today's show; no Recently added" (assumes no browser test creates a show); "axe passes and nothing scrolls sideways at both widths" | e2e |
| 2.12-r | The homepage's hero: at 1440 px the text column and the photo are within 15% of each other's height; at 390 px the photo follows the text (HSA-390). | `tests/e2e/public-home.spec.ts` → "at 1440 px the hero's text column and photo are about as high as each other; on a phone the photo follows the text" | e2e |
| 2.12-s | Browse by year draws one bar per year from the shows index's counts: the tallest year fills the height, a year with one show still has a visible bar, and each year is a link named "1978, 108 shows" (HSA-390). | `src/components/ui/home/bar-scale.test.ts` → "fills the height for the tallest year and scales the others to it"; "gives a year with one show the lowest visible bar"; `src/lib/data/wording/lists.test.ts` → "name a year with its number of shows"; `tests/e2e/public-home.spec.ts` → "Browse by year draws a bar per year; each year is a link named with its count" | unit, e2e |
| 2.12-t | The homepage's example searches come from shows the page already reads (the first date, song, place and band found), repeat nothing and are empty with no show (HSA-390). | `src/lib/data/public/home-examples.test.ts` | unit |
| 2.12-u | The shows index gives `datedTotal`, the shows with a year; an undated show is in `total` and not in `datedTotal` (HSA-390). | `tests/db/public-show-list.test.ts` → "counts an undated show in the total but not in the dated total the year bars add up to" | db |

## 2.13 evidence

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.13-a | Nothing is ever marked "verified". | `src/lib/shows/sources.test.ts` → "never uses the word verified" | unit |
| 2.13-b | A citation whose only evidence is private is dropped; a private contributor stays unnamed. | `tests/db/public-show.test.ts` → "drops a citation whose only evidence is private, and keeps a private contributor unnamed" | db |
| 2.13-c | The "Sources:" line names each kind of evidence once, and is empty with no citation. | `src/lib/shows/sources-line.test.ts` → "names each kind of evidence once, in the order the citations give them" | unit |
| 2.13-d | A record's evidence includes the evidence of every change to it. | `tests/db/agent-changes.test.ts` → "lists the evidence of every change to a record, newest first" | db |

## 2.14 references

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.14-a | Backlinks: the save rewrites the rows when a text adds or removes a link (item 52). | `tests/db/backlinks.test.ts` → "rewrites the rows when an edit adds one link and removes another" | db |
| 2.14-b | "Written about in" comes from public sources only. | `tests/db/public-places.test.ts` → "gives 'written about in' from public sources and outside links from verified IDs" | db |
| 2.14-c | A reference whose source record is private is left out. | — | |
| 2.14-d | A work's appearances besides its plays: as a tune, quoted, talked about. | — | |

## 2.15 text

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.15-a | Wikilinks are read one way: dates, typed links and link text. | `src/lib/wikilinks.test.ts` → "reads dates, typed links and link text" | unit |
| 2.15-b | A wikilink links to the record's address today. | `tests/db/text.test.ts` → "links a wikilink to a public record, at its address today" | db |
| 2.15-c | A private or missing target becomes plain words. | `src/lib/data/text/rewrite.test.ts` → "makes a Markdown link when the answer has a path, and plain words when it has none" | unit |
| 2.15-d | Broken links are listed for the admin. | — | |
| 2.15-e | A guide page shows its record's title and its text through the text module. | `tests/e2e/public-site-pages.spec.ts` → "a guide page shows its record's title and its text through the text module" | e2e |
| 2.15-g | A page text writes and rewrites its backlinks at save (item 144). | `tests/db/page-text.test.ts` → "writes and rewrites the backlinks of a page text at save" | db |
| 2.15-h | A public page shows its record's page text; `getRecord` returns it. | `tests/db/page-text.test.ts` → "shows the record's page text on the page data, and returns it from getRecord" | db |
| 2.15-i | "Mentioned in" lists a public record whose page text links here, and never a private one. | `tests/db/page-text.test.ts` → "lists a public record in 'mentioned in', and never a private one" | db |
| 2.15-j | An undo that restores a record writes again the backlinks of the page texts that linked to it. | `tests/db/page-text.test.ts` → "writes the backlinks again when an undo restores a record that page texts linked to" | db |
| 2.15-k | A note's lead is its first line as plain words, cut short; a wikilink gives the author's words, never a record's name (HSA-385). | `src/lib/data/text/lead.test.ts` → "gives a wikilink the author's words, never a record's name" | unit |
| 2.15-f | The public error page shows no error details and no record data (architecture P22, 6.2). | — | |

## 2.16 search

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.16-a | A name is matched one way: case, accents, ampersands, punctuation and spaces ignored. | `src/lib/fold-name.test.ts` → "ignores case, accents, ampersands, punctuation and spaces" | unit |
| 2.16-b | A work is found by its title, other names and match spellings; a reader sees only the title. | `tests/db/search.test.ts` → "finds a work by an other name and by a match spelling, and shows only the title" | db |
| 2.16-c | Search never finds a private record. | `tests/db/search.test.ts` → "never finds a private record, by name, other name or match spelling" | db |
| 2.16-d | A typed year, month or date goes to its page. | `src/lib/data/search/dates.test.ts` → "reads a year and a month" | unit |
| 2.16-e | Shows are found by their event name. | `tests/db/search.test.ts` → "lists every public show of the event, marked when it does not count" | db |
| 2.16-i | An event name that only private shows hold is never found. | `tests/db/search.test.ts` → "never finds an event name that only private shows hold" | db |
| 2.16-f | Suggestions as you type: one query, no whole-archive pass. | `tests/db/search.test.ts` → "makes one query and reads no whole-archive pass" | db |
| 2.16-g | Matching a work or a source gives one, several or none: never a guess (item 142). | `tests/db/search-records.test.ts` → "says several when more than one record matches, and tells the agent to ask" | db |
| 2.16-h | A source is found by its other name or its Zotero key (item 42). | `tests/db/search-records.test.ts` → "finds a person by an other name and a source by an other name or Zotero key" | db |

## 2.17 changes

| # | Rule | Kept test | Level |
|---|---|---|---|
| 2.17-a | A change reads one way: a stored item gives the same text as its preview. | `src/lib/changes/readout.test.ts` → "builds the same text from a stored item as from the preview item" | unit |
| 2.17-b | A change shows who can see each record in words, with no raw flags or system fields. | `src/lib/changes/readout.test.ts` → "words who can see each record and shows no raw flags or system fields" | unit |
| 2.17-c | Pending previews, newest first. | `tests/db/pending-preview.test.ts` → "lists open previews newest first, with counts" | db |

## 3.1 The one shared save

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.1-a | A preview writes nothing; the apply writes one changeset. | `tests/db/agent-changes.test.ts` → "previews a change without writing it, then applies it with a changeset" | db |
| 3.1-b | A preview token works once. | `tests/db/agent-changes.test.ts` → "works once" | db |
| 3.1-c | A token expires, and works only for its own user. | `tests/db/agent-changes.test.ts` → "refuses an expired token and another user's token" | db |
| 3.1-d | The apply is all or nothing. | `tests/db/agent-changes.test.ts` → "rolls back the whole apply when one edit fails" | db |
| 3.1-e | A `ref` lets a later edit point at a record made in the same save. | `tests/db/admin-save.test.ts` → "creates a segment and a record that points at it in one save" | db |
| 3.1-f | The changeset records the user, the path, the evidence and one item per record. | `tests/db/admin-save.test.ts` → "writes one ADMIN changeset with the user, the evidence and the items" | db |
| 3.1-g | A slug follows a rename or a new date in the same save, and the old address forwards in one hop. | `tests/db/slugs.test.ts` → "renames a work and changes a show's date: both slugs follow, and every old address forwards in one hop" | db |
| 3.1-h | A note stays while another record still uses it (item 103). | `tests/db/show-editor.test.ts` → "keeps a removed note that another record still uses" | db |
| 3.1-i | A delete takes everything that hangs from the record, all the way down, in one changeset. | `tests/db/row-moves.test.ts` → "deletes a row whose lineup entries have instruments, a note and a citation, in one changeset" | db |
| 3.1-j | Moving a row to another set changes its set and its place only. | `src/lib/shows/draft-moves.test.ts` → "a row moved to another set changes its set, its place and nothing else" | unit |
| 3.1-k | A setbreak makes a new set and moves the rows into it, in one changeset. | `src/lib/shows/draft-moves.test.ts` → "a setbreak makes a new set and moves the rows into it in the same changeset" | unit |
| 3.1-l | Joining sets moves the rows to the end of the set above and deletes the set. | `src/lib/shows/draft-moves.test.ts` → "joins a set with the set above: its rows go to the end of that set and the set is deleted" | unit |
| 3.1-m | No citation is written from the save's evidence (item 109). | — | |
| 3.1-n | A pasted setlist becomes rows; an unmatched title is flagged. | — | |
| 3.1-o | Deleting a show with all its parts, then undoing it, leaves every table identical. One action is one changeset. | `tests/db/compound-actions.test.ts` → "deletes a show with every part in one changeset, and an undo brings it all back identical" | db |
| 3.1-p | A record that other records only point at is not a part: the delete is refused and names them. | `tests/db/compound-actions.test.ts` → "refuses to delete a record that other records only point at, and names them" | db |
| 3.1-q | An agent's delete with parts counts as one edit. | `tests/db/compound-actions.test.ts` → "counts one delete with parts as one edit for an agent" | db |
| 3.1-r | A linked source with creators deletes with its creators, and undo restores them; a creator alone is still refused. | `tests/db/compound-actions.test.ts` → "deletes a source linked to Zotero with its creators, and an undo brings the creators back" | db |
| 3.1-s | A merge repoints every reference and every old address to the survivor, in one hop, and undo reverses it. | `tests/db/compound-actions.test.ts` → "repoints every reference and every address to the survivor, in one hop, and an undo reverses it" | db |
| 3.1-t | Robert Hunter is never the record merged away; an agent has no merge. | `tests/db/compound-actions.test.ts` → "never merges Robert Hunter away, and an agent has no merge" | db |
| 3.1-u | Two shows of one night merge: the loser's lineup and notes move and its address forwards. | `tests/db/compound-actions.test.ts` → "merges two shows of one night: the loser's lineup and notes move, and its address forwards" | db |
| 3.1-v | A merge refuses a record merged into itself or into a record that is not of its kind. | `tests/db/compound-actions.test.ts` → "refuses to merge two records of different kinds or a record into itself" | db |
| 3.1-w | Moved segments keep their order and get distinct, ordered sort keys; the others keep theirs; one undo reverses the move. | `tests/db/compound-moves.test.ts` → "moves segments between neighbours, keeps their order, and gives every set distinct sort keys" | db |
| 3.1-x | A move, a step, a split and a join never change a segue (`joinsNext`), in the draft and on the server. | `tests/db/compound-moves.test.ts` → "never changes a segue: a move in a medley, out of it, a split and a join leave every joinsNext as it was"; `src/lib/shows/draft-moves.test.ts` → "never changes a segue: a move in a medley, out of it, a split and a join leave every joinsNext as it was" | db, unit |
| 3.1-y | A split makes a new set with the set numbers of the editor's setbreak, keeps the sort keys, and one undo reverses it. | `tests/db/compound-moves.test.ts` → "splits a set before a segment into a new set, with the numbering and the keys"; `src/lib/compound/compound.test.ts` → "planBreak" | db, unit |
| 3.1-z | A join moves the segments to the end of the set above, in order, and deletes the set with its own lineup. | `tests/db/compound-moves.test.ts` → "joins a set with the set above: the segments go to the end in order, and the set goes with its own lineup" | db |
| 3.1-aa | Every part named in the parts table exists and points at its owner. | `src/lib/compound/compound.test.ts` → "the parts table" | unit |

## 3.2 The rules every save enforces

| # | Rule | Kept test | Level |
|---|---|---|---|
| 1 | The record's `rev` is the one the edit read; otherwise nothing is written and both versions show. | `tests/db/admin-save.test.ts` → "writes nothing and returns both versions when the rev is stale" | db |
| 2 | Every fact record has its own `Entity` row and is deleted through it. | `tests/db/agent-changes.test.ts` → "removes the entity row of a deleted record in the same transaction" | db |
| 3 | A delete leaves nothing pointing at the record. | `tests/db/agent-changes.test.ts` → "refuses to delete a segment that still has a reference, and names the reference" | db |
| 4 | The save names its evidence, or says "own knowledge". | `src/lib/validation/content.test.ts` → "needs exactly one kind of evidence" | unit |
| 5 | A distinct order on a date: shows on one date with the same time, or with no time, each have an order, and the orders differ. (The editor's default time for a label is not built yet.) | `tests/db/show-times.test.ts` → "refuses a save that leaves two shows on one date and time without distinct orders, and takes one that orders both" | db |
| 6 | A show with a place uses one of the place's names; a new show takes the latest name. | `tests/db/save-rules.test.ts` → "rule 6: refuses a show with a place and no place name, gives a new show the place's latest name, and lets an undo bring back an old break" | db |
| 7 | A show has a show type. | `tests/db/constraints.test.ts` → "refuses a show with no show type" | db |
| 8 | A slug follows its rule, and its old address is kept. | 3.1-g and 2.6-r to 2.6-t | db |
| 9 | Sets in a show have distinct positions; one main set uses the type "Set". | `tests/db/save-rules.test.ts` → "rule 9: refuses two sets at one position, and a show's one main set typed other than Set" | db |
| 10 | An event kind is set only with an event name. | `tests/db/save-rules.test.ts` → "rule 10: refuses an event kind on a show with no event name" | db |
| 11 | A set is a flat list: its segments have distinct sort keys; none sits inside another (a segment has no parent column). | `tests/db/save-rules.test.ts` → "rule 11: refuses two segments with one sort key in a set" | db |
| 12 | A talk segment names at most one speaker. | `tests/db/save-rules.test.ts` → "rule 12: refuses a second speaker on a talk segment" | db |
| 13 | What hangs from a segment belongs to its work; an appearance points at a motif. | `tests/db/save-rules.test.ts` → "rule 13: refuses a portion from another work, and an appearance that is not a motif", "rule 13: refuses a singer's passage from another work (HSA-353)" | db |
| 14 | A segment's summary is 300 characters or less. | `src/lib/validation/content.test.ts` → "accepts a segment summary up to 300 characters and the recording-played delivery" | unit |
| 15a | A lineup entry sits at exactly one level. | `tests/db/constraints.test.ts` → "lineup entry: exactly one of band, show, set, segment" | db |
| 15b | Member dates are only on a band's entries. | `tests/db/constraints.test.ts` → "lineup entry: member dates only at band level" | db |
| 16 | A bill row belongs to a show and names exactly one act. | `tests/db/constraints.test.ts` → "bill entry: one of band or person (its show is required, item 145a)" | db |
| 16b | Positions on a show's bill are distinct. | `tests/db/save-rules.test.ts` → "rule 16: refuses two acts at one position on a show's bill" | db |
| 17 | A credit on a passage names the passage's own work. | `tests/db/credit-passage.test.ts` → "refuses a passage from a different work" | db |
| 18b | A match spelling belongs to one work only; a display version is a version of that work. | `tests/db/save-rules.test.ts` → "rule 18: refuses a match spelling on two works, and a display version of another work" | db |
| 18 | A work's shown other names are among its other names. | `tests/db/work-names.test.ts` → "rejects a create with a shown name that is not an other name" | db |
| 19 | No place sits inside itself, at any depth (the place module's `chainOf`, on parents the save reads itself); a place keeps a name. | `tests/db/save-rules.test.ts` → "rule 19: refuses a place inside itself at any depth, and a place with no name" | db |
| 19-db | The database refuses a place that is its own parent. | `tests/db/constraints.test.ts` → "a place cannot be its own parent" | db |
| 20 | A note is attached to at least one record. | `tests/db/save-rules.test.ts` → "rule 20: refuses a note attached to no record" | db |
| 21 | A list value in use cannot be deleted. | `tests/db/admin-lists.test.ts` → "counts the records that use a value, and refuses to delete it with a plain message" | db |
| 22b | A source linked to Zotero keeps its date. | `tests/db/save-rules.test.ts` → "rule 22: refuses a change to the date of a source linked to Zotero" | db |
| 22 | A source linked to Zotero keeps its title. | `tests/db/agent-changes.test.ts` → "refuses to change the title of a linked source" | db |
| 22c | A source linked to Zotero keeps its creators: the save adds none and deletes none, for the admin and the agent (HSA-310). | `tests/db/save-rules.test.ts` → "rule 22: refuses to add, change or delete a creator of a source linked to Zotero" | db |
| 23a | An agent writes only the content tables, and may add a list value. | `src/lib/content-access.test.ts` → "lets the tools create exactly the writable group and the lists" | unit |
| 23b | An agent cannot change or delete a list value. | `src/lib/content-access.test.ts` → "refuses a change or delete of a list value, and allows a delete of a content record" | unit |
| 23c | An agent cannot write a field marked `AGENT-READ-ONLY`. | `src/lib/visibility/private-fields.test.ts` → "holds every field the schema marks AGENT-READ-ONLY, and the agent's tools refuse exactly those" | unit |
| 23d | One agent call holds about 50 edits. | `tests/db/write-roles.test.ts` → "still stops an agent at 50 edits" | db |
| 23e | The role decides the path: an agent cannot pass as the admin. | `tests/db/write-roles.test.ts` → "does not let an agent pass itself off as the admin" | db |
| 24 | A citation's aspect fits the kind of record it cites: the show editor's aspects cite a show, a set or a segment (HSA-333). | `tests/db/save-rules.test.ts` → "rule 24: takes each show-editor citation aspect on its own kind of record, and refuses it on another"; `src/lib/citations/aspects.test.ts` | db, unit |
| 25 | A record's date range ends after its whole start is over: no one-day range, no end before the start, no "1980 to 1980-06" (but "May 1977 to May 1977" is a range inside that month, HSA-343), on every type with a range (`endFollowsStart`; HSA-338). The show editor's date box asks the same function. | `tests/db/save-rules.test.ts` → "rule 25: refuses a date range whose end does not come after its whole start, on every record with a range"; `src/lib/order/date-range.test.ts` → "endFollowsStart"; `src/lib/partial-date.test.ts` | db, unit |
| 26 | A record's date can be: a real calendar day, a month only with a year, a day only with a month, a year from 1 to 9999, and a show's order on the date from 1 (HSA-344). The editors' date boxes and order box ask the same functions (`dateSpanProblem`, `orderOnDateProblem`). A stored bad date blocks only a save that writes that record. | `tests/db/editor-mcp-sync.test.ts` → "rule 26: refuses a day that does not exist, an end with no start, year 0 and an order on the date below 1", "rule 26: a stored bad date blocks only a save that writes that record"; `src/lib/dates/validity.test.ts` | db, unit |
| 27 | A version says where its words are taken from: a book names its source (the page is optional); his performances name no source and no page; only a words version says it; a source or a page needs a book (`wordsFromProblem`; HSA-366). A source that a version takes its words from cannot be deleted, and the refusal names the version. | `tests/db/save-rules.test.ts` → "rule 27: refuses a book with no source and his performances with a source; takes a book with its page (HSA-366)"; `tests/db/editor-mcp-sync.test.ts` → "where a version's words are taken from sets, reloads, changes and clears through the agent's path; its book cannot be deleted (HSA-366)" | db |
| 28 | A row ticks only variants of its words version; a row whose words version is not determined ticks none. The check runs on rows whose words version changed and on rows that tick a variant the save wrote (`variantTicks`; HSA-367). | `tests/db/save-rules.test.ts` → "rule 28: a row ticks only variants of its words version, and none while its words version is not determined (HSA-367)" | db |
| 29 | A variant changes version only while no row ticks it; the refusal lists each row by show date, band, set and row (`variantMoves`, after every edit of the call; HSA-367). | `tests/db/save-rules.test.ts` → "rule 29: a variant changes version only while no row ticks it; the refusal names each row (HSA-367)" | db |
| 30 | A rendition has a description; the save trims it, and a blank one is none (`renditionDescription`; HSA-367). | `tests/db/save-rules.test.ts` → "rule 30: a rendition needs a description; a blank one is none (HSA-367)", "the report runs every rule over the whole database and lists the breaks a save never saw" | db |
| 31 | The passage at a place of a version, and a passage a variant changes, belong to the version's work (`passageWork`; HSA-367). | `tests/db/save-rules.test.ts` → "rule 31: the passage of a place, and the passage a variant changes, belong to the version's work (HSA-367)" | db |
| 32 | A passage that a row uses (a portion entry, a rendition, a singer's scope, an appearance) cannot be deleted; the refusal lists each row as "1981-03-14 · Test Band · Test Song" (`rowsUsingPassage` in `findAttached`; HSA-367). Places and variant passages go with a delete with parts. Both routes give the same words. | `tests/db/save-rules.test.ts` → "rule 32: a passage that a row uses cannot be deleted; places and variant passages go with a delete with parts (HSA-367)"; `tests/db/editor-mcp-sync.test.ts` → "a passage that two rows use cannot be deleted; both routes list the rows by date, band and song (HSA-367)" | db |
| 33 | A version that a row, a place or a variant uses cannot be deleted, with its parts or without, unless its work is deleted in the same save. The refusal has the words of the editor's reason (`versionInUseWords`; HSA-369). | `tests/db/lyrics-editor.test.ts` → "the save refuses the delete that the editor greys out (rule 33)" (a row, a place, a variant, and a work delete that goes through) | db |
| 35 | A variant that a row ticks cannot be deleted; the refusal lists each row as "1981-03-14 · Test Band · set 1, row 2" (`rowsTickingVariant` in `findAttached`, worded by `variantInUseHead`; HSA-371). The lyric page's greyed-out delete starts with the same words. | `tests/db/lyrics-editor.test.ts` → "a variant that a row ticks: Used at lists the row, its version is locked, and the save refuses its move and its delete with the row named"; `tests/db/editor-mcp-sync.test.ts` → "a variant the agent makes loads on the lyric page; while a row ticks it, its move and its delete are refused in the same words on both routes (HSA-371)" | db |
| 36 | A show is not deleted with its parts while a citation on a record outside it names its recording, a mention on a record outside it names the show or a record of it, or a saved change names its recording as evidence. The refusal names each by where it is, never by ID (`showInUseRefusal`, run by `expandEdits`, worded by `showInUseWords`; HSA-393). The show editor's delete review shows the same words. | `tests/db/show-delete.test.ts` → "refuses while a record outside the show cites its recording or mentions it, naming each by where it is, and while a change names the recording as evidence"; `tests/db/editor-mcp-sync.test.ts` → "a show's delete from the editor and an agent's delete Show with parts take the same records, and are refused in the same words (HSA-393)" | db |
| 37a | A work is not deleted with its parts while a record outside it points at it or at one of its parts: a row that plays it, takes its words or tune from it, covers a passage of it or ticks a variant of it. The refusal and the editor's review name each by where it is, with a link, never as "Model #id"; the agent's delete with parts refuses in the same words (`recordUses`, run by `expandEdits`; HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a work that rows take its words or tune from, a row covers a passage of, or ticks a variant of, is refused, each row linked to its show"; "a work that rows play cannot be deleted: the review names each row with a link, and both routes refuse in the same words"; "a citation or a mention on a row with no name of its own blocks, and the row reads through its owner with a link"; `src/lib/data/compound/record-uses.test.ts` (every kind of record is named through its owner, with a link) | db, unit |
| 37b | A person is not deleted with its parts while a record outside it points at them: a credit, a usual singer, a member entry, a vocal entry, a recording, a version, a variant, a citation or a mention (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a person that credits, singers, member entries, vocal entries, tapes, versions and variants point at is refused, each named by where it is, with a link" | db |
| 37c | A band is not deleted with its parts while a show, a set or a bill row points at it (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a band that a set or a bill row points at is refused, and a place that a show's name or a work's place written points at" | db |
| 37d | A place is not deleted with its parts while a show, a place inside it, a show's name of it or a work's place written points at it (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a band that a set or a bill row points at is refused, and a place that a show's name or a work's place written points at"; "a person, band, place or source that another record points at is refused, named by where that record is" | db |
| 37e | A source is not deleted with its parts while a citation or a version's words point at it (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a source that a version takes its words from is refused, the version linked to its lyric page"; "a person, band, place or source that another record points at is refused, named by where that record is" | db |
| 37f | A mention on another record that names the record or one of its parts blocks the delete of the five kinds, as rule 36 does for a show. A record or a mention that the same call deletes does not block. A record that the same call updates blocks no more only if the update moves the pointer off the record (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a work that rows play cannot be deleted: the review names each row with a link, and both routes refuse in the same words"; "the same call may delete the record that mentions the work, or the mention itself, and the delete goes"; "an update in the same call ends the block only if it moves the pointer off the record" | db |
| 37g | A record that a saved change names as its evidence cannot be deleted; the words say so and suggest a merge. With ordinary blockers too, the refusal gives both pieces of advice (`blockAdvice`). A link between two records and a wikilink do not block: the review names the other record (HSA-402). | `tests/db/record-delete-blocks.test.ts` → "a person or a source that a saved change names as its evidence cannot be deleted: the words say so and suggest a merge"; "a link between two records, and a wikilink, do not block: the review names the other record, the delete goes and the Undo restores both" | db |
| 38 | Robert Hunter's person record is never deleted, with its parts or without, on any path (`HUNTER_DELETE_WORDS`; HSA-402). | `tests/db/record-delete-blocks.test.ts` → "Robert Hunter's person record can never be deleted, with its parts or without, on any route" | db |
| 39 | A work, person, band, place or source merges into another of its kind from its editor. The review lists what moves, what goes because the kept record has the same, the names it takes and the addresses that send readers on, from a trial of the shared merge that is rolled back. One change moves everything; the old address answers with one 301 to the kept record; one Undo puts both records back (`recordMergePlan`, `mergeRecord`; HSA-403). | `tests/db/record-merge.test.ts` → "Work: the review lists what moves, everything moves in one change, the old address redirects, and one Undo puts both records back" (and Person, Band, Place, Source); "names what goes because the record that stays already has the same"; `tests/e2e/admin-record-merge.spec.ts` (a song and a place, axe clean) | db, e2e |
| 39a | The name and other names of the record that goes become other names of the work, person or source that stays, once each, folded as search folds them; a shown name stays shown (`mergedNames`; HSA-403). | `src/lib/compound/merge-names.test.ts`; `tests/db/record-merge.test.ts` (the kept record's other names, per kind) | unit, db |
| 39b | A merge is refused in plain words in the review: Robert Hunter as the record that goes, a public and a private record, a record into itself, and a clash on a unique value that only the trial finds. The agent has no merge (HSA-403). | `tests/db/record-merge.test.ts` → "refuses in plain words: Robert Hunter, a public and a private record, the record itself"; "refuses in words, never an error, a clash on a unique value that only the trial finds"; "stays an admin action: the agent's merge is refused" | db |
| 39c | An identical credit, usual singer, link between a source and a work, citation, lineup entry or suite link, and a motif passage with the same key, is a twin: the survivor's row stays and what hangs from the copy moves to it. A row that differs in its role or instrument is not a twin (HSA-403). | `tests/db/record-merge.test.ts` → "drops an identical credit, usual singer, link between a source and a work, and citation, and moves what hangs from it"; "drops an identical lineup entry and keeps one that differs in its instrument"; "drops an identical link between a source and a work"; "treats two passages with the same motif key as twins: the survivor's stays, what used the other points at it" | db |
| 39d | A suite's links take the positions after the survivor's own, and a link that would make a work a part of itself goes, with a line in the review (HSA-403). | `tests/db/record-merge.test.ts` → "puts a suite's links after the survivor's own: a part at the same position no longer clashes"; "drops the link that would make a work a part of itself, and says so" | db |
| 39e | The saved changes that name the record that goes as their evidence name the record that stays, in the same change; one Undo points them back. Two duplicates that are both evidence can merge (HSA-403). | `tests/db/record-merge.test.ts` → "Person: the changes that name the record that goes as their evidence name the one that stays, and one Undo points them back" (and Source); "two duplicates that both saved changes name as evidence can be merged" | db |
| 39f | Everything that points at a person or a band moves in a merge: credits, lineup and vocal entries, bill rows, source creators, recordings as taper, who delivered a segment, shows and sets (HSA-403). | `tests/db/record-merge.test.ts` → "moves everything of a person: credits, lineup and vocal entries, bill rows, source creators, recordings as taper, and the one who delivered a segment"; "moves everything of a band: its show, its set and its bill row" | db |
| 39g | A merged part keeps a repeated part of a suite: a link at another position is not a copy when the part merges (HSA-403). | `tests/db/record-merge.test.ts` → "keeps a repeated part" |
| 39h | Two lineup entries of one show for the same person join: the kept entry takes the instruments, the singing and what hangs from the copy; a different certainty keeps both (HSA-403). | `tests/db/record-merge.test.ts` → "joins two lineup entries", "keeps two lineup entries" |
| 39i | A clash the review missed comes back as `blocked` with the clash words, and a redo after the evidence's status changed works. A change summary words the evidence as the review does (HSA-403). | `tests/db/record-merge.test.ts` → "refuses in words", "a redo after", "words the evidence" |
| tidy | On every path the save trims names, titles, note text, a portion note and a segment's summary (a blank display name or summary is none, HSA-348), and clears the extent and portion note of a talk segment, as the show editor does (HSA-344). The agent's preview says when it drops a sent extent or portion note (HSA-348). An undo restores exactly. | `tests/db/editor-mcp-sync.test.ts` → "clears the extent and portion note of a talk segment, on a create and on an update", "trims names, titles, note text, a portion note and a summary; a blank display name or summary is none" | db |
| band | A new band is not one of Hunter's bands unless the save says so: the column default, for the show editor and an agent alike (HSA-344). | `tests/db/editor-mcp-sync.test.ts` → "a band an agent makes without the field is not one of Hunter's bands"; `tests/db/new-place-band.test.ts` | db |
| db-words | A rule the database holds (a check constraint, the show's place-name key) reads in plain words in the save. | `tests/db/save-rules.test.ts` → "says a rule the database holds in plain words" | db |
| report | The whole-database report runs every rule and lists the breaks a save never saw (the import's report and `/admin/rules`). | `tests/db/save-rules.test.ts` → "the report runs every rule over the whole database and lists the breaks a save never saw" | db |
| db | The database refuses a delete of a record that others point at, and the save says so in words. | `tests/db/constraints.test.ts` → "refuses to delete a record that other records point at" | db |
| db | A citation names a source, a recording or a contributor. | `tests/db/constraints.test.ts` → "citation: needs a source, a recording or a contributor" | db |

## 3.3 Changesets

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.3-a | A preview that is never applied expires; an applied one reads as applied. | `tests/db/pending-preview.test.ts` → "reads an expired preview as expired and an applied one as applied, and lists neither" | db |
| 3.3-b | Items keep record IDs as plain values, so history outlives a deleted record. | `tests/db/agent-changes.test.ts` → "reads a delete on the Changes page" | db |
| 3.3-c | The admin applies an agent's open preview, which stays the agent's change, or discards it, which then saves nothing; an agent cannot discard (HSA-310). | `tests/db/pending-preview.test.ts` → "lets the admin apply an agent's open preview, and discard another, which then saves nothing" | db |

## 3.4 Undo

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.4-a | Undo reverses a whole changeset, never part of one. | `tests/db/undo.test.ts` → "undoes a whole changeset of several records, never part of one" | db |
| 3.4-b | An undo is a changeset of its own, and can be undone. | `tests/db/undo.test.ts` → "undoes an undo: the first change applies again and counts as applied" | db |
| 3.4-c | Undo is refused when a later change touched the same record, and names that change. | `tests/db/undo.test.ts` → "refuses when a later change touched the same record, and names that change" | db |
| 3.4-d | A deleted record comes back with the same ID. | `tests/db/undo.test.ts` → "brings a deleted record back with the same ID and the old values" | db |
| 3.4-e | Undo restores the exact previous state: every field, every dependent row, the old addresses, the backlinks. | `tests/db/undo-restore.test.ts` → "brings back every field, every dependent row, the old addresses and the backlinks" | db |
| 3.4-f | Undo runs through preview and apply. | `tests/db/undo.test.ts` → "works through preview and apply with a token, as the MCP tool does" | db |
| 3.4-g | An agent cannot undo the admin's change. | `tests/db/write-roles.test.ts` → "refuses an agent's undo of the admin's change, a list value included" | db |
| 3.4-h | Undo works only while the column names are as they were (item 122). | — | |

## 3.5 The MCP tools

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.5-a | The admin and the MCP tools build the same changeset from the same edits. | `tests/db/show-editor.test.ts` → "takes the edits a draft builds in its preview, unchanged" | db |
| 3.5-b | The import rules page is private and the agent cannot expose, rename or delete it (item 115). | `tests/db/import-rules.test.ts` → "refuses agent edits that expose, rename or delete the page" | db |
| 3.5-c | Only an agent token opens the MCP tools. | `tests/db/auth.test.ts` → "acts as the agent user and never as an admin" | db |
| 3.5-d | `find_work` says one, several or none, by title, other name or match spelling (HSA-314). | `tests/db/mcp-find-and-list.test.ts` → "find_work reports one, several or none, by title, other name and match spelling" | db |
| 3.5-e | `find_source` finds a source by title, other name, key or Zotero key; a key matches whole (item 42). | `tests/db/mcp-find-and-list.test.ts` → "find_source finds a source by title, other name, key and Zotero key, and a key matches whole" | db |
| 3.5-f | `list_changes` lists applied changes newest first, marks an undone change and an undo, and lists the open previews apart. | `tests/db/mcp-find-and-list.test.ts` → "lists applied changes newest first, marks an undone one and the undo, and lists open previews apart" | db |
| 3.5-g | The server offers `preview_undo`, `find_work`, `find_source` and `list_changes`, and no tool named `undo`. | `tests/e2e/agent-mcp.spec.ts` → "tells a new client to read the import rules, serves them, and shows an edit at once" | e2e |
| 3.5-h | `get_record` on a show gives its bill, its lineup entries, its vocal entries and its mentions, each with the `id` and `rev` an update or delete takes, read through the show editor's read (HSA-345). | `tests/db/mcp-show-parts.test.ts` → "reads a show's bill, lineup, vocals and mentions, and updates and deletes one of each through the apply" | db |

## 3.6 Bulk replay

Not built (left to later work). No rule to keep.

## 3.7 The imports

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.7-a | The legacy import accounts for every old row. | `tests/db/import-legacy.test.ts` → "accounts for every old row" | db |
| 3.7-b | The old "uncertain" flag becomes a certainty. | `tests/db/import-legacy.test.ts` → "maps the uncertain flags to certainty" | db |
| 3.7-c | Every record with a page gets a slug; show slugs follow the rule; each old slug forwards in one hop. | `tests/db/import-legacy.test.ts` → "sets show slugs by the rule, fills every missing slug, and forwards each old slug in one hop (HSA-299)" | db |
| 3.7-d | The import writes no citation and no contributor person (items 119, 120). | `tests/db/import-legacy.test.ts` → "makes no citation and no contributor person (items 119, 120)" | db |
| 3.7-e | The import writes no private flag on the parts of a private show (Q1). | — (a test asserts the old rule; see *Open points*) | |
| 3.7-f | The import rules page comes from the rules file and keeps the curator's edits. | `tests/db/import-rules.test.ts` → "takes its body from the rules file, replaces only the placeholder, and keeps edited text (HSA-219)" | db |
| 3.7-g | The ten spurious shows with no show type get "public performance". | `tests/db/import-legacy.test.ts` → "gives a spurious show with no old type the type Public Performance (Q5)" | db |
| 3.7-h | No show groups: each becomes an event name and kind on its shows. | `tests/db/import-legacy.test.ts` → "puts each event's name, as billed without its year, and its kind on its shows, and makes no show group (item 147)" | db |
| 3.7-i | The credits guide page gets the names of the old site's contributors. | — | |
| 3.7-j | A reported reviewed fix that matched nothing is listed; one that applied is not (HSA-205). | `tests/db/import-legacy.test.ts` → "reports a reviewed fix that matched nothing, and not one that applied (HSA-205)" | db |
| 3.7-k | The reviewed list's show certainties apply, and the show leaves list 15 (item 129). | `tests/db/import-legacy.test.ts` → "applies the reviewed show certainties and takes the show off list 15 (item 129)" | db |
| 3.7-l | A reviewed work certainty and played certainty reach a segment (items 126, 129). | `tests/db/import-legacy.test.ts` → "applies a reviewed work certainty and played certainty to a segment (items 126, 129)" | db |
| 3.7-m | An uncertain song stays a work; the certainty of its other segments is left alone (item 105). | `tests/db/import-legacy.test.ts` → "keeps an uncertain song as a work and leaves its other segments' certainty alone (item 105)" | db |
| 3.7-n | The reviewed list's stage-talk fixes apply (items 64, 111, 128). | `tests/db/import-legacy.test.ts` → "applies the stage-talk fixes from review list 03 (items 64, 111, 128)" | db |
| 3.7-o | The reviewed list adds a tease before a performance and a quote after it (review list 18). | `tests/db/import-legacy.test.ts` → "adds a tease before a performance and a quote after it, as fragments (review list 18)" | db |
| 3.7-p | Note lists feed quotes and teases that Hunter does not play. | `tests/db/import-legacy.test.ts` → "feeds the new note lists: quotes and teases, reported, Hunter does not play; an album note stays a note" | db |
| 3.7-q | Hunter is absent for the shows and segments of the lineup rule (solo Hunter). | `tests/db/import-legacy.test.ts` → "drops a lineup row that repeats the band, keeps an exception, and marks the others absent for solo Hunter" | db |
| 3.7-r | A reviewed credit marked with "?" is possible (review list 08). | `tests/db/import-legacy.test.ts` → "credits a name marked with ? as possible (review list 08)" | db |
| 3.7-s | A name on the review list makes no credit and is listed (item 121). | `tests/db/import-legacy.test.ts` → "makes no credit for a name on the review list, and lists it (item 121)" | db |
| 3.7-t | The reviewed list orders a fixed suite's parts (review list 09). | `tests/db/import-legacy.test.ts` → "orders a fixed suite's parts from the reviewed list, with a part no tag names and a new work (review list 09)" | db |
| 3.7-u | A concept album's tracks follow its suite order (review list 09). | `tests/db/import-legacy.test.ts` → "makes a concept album's tracks from its suite order, keeping a track number it has (review list 09)" | db |
| 3.7-v | The reviewed list corrects an interview show's content type and gives its show type. | `tests/db/import-legacy.test.ts` → "makes no interview of a show whose content type the reviewed list corrects, and takes its show type from the list" | db |
| 3.7-w | An interview show gets the type Interview (item 96). | `tests/db/import-legacy.test.ts` → "gives an interview show the type Interview, whatever its old event type (item 96)" | db |
| 3.7-x | A season date loses its month; a time of day moves to the time label (item 22). | `tests/db/import-legacy.test.ts` → "clears the month of a season date and moves a time of day to the time label (item 22)" | db |
| 3.7-y | The sets of a Poetry Reading show get the Reading set type (item 16). | `tests/db/import-legacy.test.ts` → "gives the sets of a Poetry Reading show the Reading set type (item 16)" | db |
| 3.7-z | An imported show is not public in any public read (item 120). | `tests/db/import-legacy.test.ts` → "is not public in any public read of a show (item 120)" | db |
| 3.7-aa | A contributor line leaves the public note for the show archive (items 119, 120). | `tests/db/import-legacy.test.ts` → "moves a contributor line out of the public note and into the show archive (items 119, 120)" | db |
| 3.7-ab | An interview's segment takes the show's private setting. | `tests/db/import-legacy.test.ts` → "puts an interview in the show's existing set, and gives its segment the show's private setting" | db |
| 3.7-ac | The import writes the agent import rules page private (HSA-219). | `tests/db/import-legacy.test.ts` → "writes the agent import rules page from the rules file, private (HSA-219)" | db |
| 3.7-ad | Every old slug gets an address. | `tests/db/import-legacy.test.ts` → "makes an address for every old slug" | db |
| 3.7-ae | A festival edition is named as billed without its year (HSA-191). | `tests/db/import-legacy.test.ts` → "puts each event's name, as billed without its year, and its kind on its shows, and makes no show group (item 147)" | db |
| 3.7-af | The reviewed list is read; a credit fix applies only on its own song. | `scripts/import-legacy/name-fixes.test.ts` → "finds a credit fix only on its own song" | unit |
| 3.7-ag | A reviewed fix counts as used when a lookup finds it or it is marked by hand; the rest are listed (HSA-205). | `scripts/import-legacy/name-fixes.test.ts` → "counts a lookup that finds an entry, or a use marked by hand, and lists the rest" | unit |
| 3.7-ah | A stage-talk fix keeps the old text as words as heard, or as the summary. | `scripts/import-legacy/name-fixes.test.ts` → "keeps the old text as the words as heard, or as the summary" | unit |
| 3.7-ai | A stage-talk fix splits a row into pieces found in order. | `scripts/import-legacy/name-fixes.test.ts` → "splits a row into pieces found in order, and stops on a passage that is missing" | unit |
| 3.7-aj | A credit marked with "?" is split off as possible (review list 08). | `scripts/import-legacy/rules.test.ts` → "credits a name marked with ? as possible" | unit |
| 3.7-ak | A season date and a time of day are read from the written date (item 22). | `scripts/import-legacy/rules.test.ts` → "reads season dates and a time of day in the written date" | unit |
| 3.7-am | A clock time is confirmed; a label (Afternoon, Early, Late, Midnight) gets its default time as possible; only shows that still tie on date and time get an order, Hunter's own show first, then the old site's order (item 95, amended). | `scripts/import-legacy/rules.test.ts` → "gives a label its default time as possible, a clock time as confirmed, and orders only the shows that tie on time" | unit |
| 3.7-an | A bare "Midnight" with no clock time on its date is the label: 24:00 as a default, possible (item 95, amended). | `scripts/import-legacy/rules.test.ts` → "reads a bare Midnight with no clock time on its date as the label's default time, possible" | unit |
| 3.7-ao | A show on the reviewed list of shows without Hunter is public, with Hunter absent and its credited public note, and counts nowhere (item 127). | `tests/db/import-legacy.test.ts` → "makes a show Hunter did not perform at public, with Hunter absent and its credited note, and counts it nowhere (HSA-400, item 127)" | db |
| 3.7-al | An edition's lineup goes onto its one show with the show's own act, after a bill from the billing text and without repeats; an edition of several shows places none (items 82, 145a). | `tests/db/import-legacy.test.ts` → "puts an edition's lineup on its one show with the show's own act, after a text bill, never on an edition of several shows (items 82, 145a)" | db |

## 3.8 Server drafts

| # | Rule | Kept test | Level |
|---|---|---|---|
| 3.8-a | A draft that is out of date shows as a conflict before the review step. | `tests/db/show-editor.test.ts` → "lets the editor change a show that an MCP edit changed, and sees an MCP edit made after the draft began as a conflict" | db |
| 3.8-b | A draft saved on one device loads on another. | `tests/e2e/admin-drafts.spec.ts` → "a draft started in one browser opens in another, for the same user" | e2e |
| 3.8-c | The review step shows the server preview, a new address included; the apply writes exactly what it showed, and clears the draft (architecture 5). | `tests/db/review-step.test.ts` → "shows the server preview, a new address included, and the apply writes exactly what it showed" | db |
| 3.8-d | The show editor keeps no container code: no parent, depth, nesting or container (item 148). | `src/lib/shows/flat-sets.test.ts` → "keeps no container code: no parent, depth, nesting or container in the editor" | unit |
| 3.8-e | A partial save keeps the draft's remainder on the server; a full save clears the draft (HSA-323). | `tests/db/review-step.test.ts` → "keeps the remainder of a draft when only some changes saved, and clears it when all saved" | db |
| 3.8-f | A draft that the server could not keep says so, and the next edit keeps it (HSA-323). | `tests/e2e/admin-drafts.spec.ts` → "a draft that the server could not keep says so, and the next edit keeps it" | e2e |
| 3.8-g | The record editor's form is locked while the review is open, and Back to editing unlocks it (HSA-323). | `tests/e2e/admin-drafts.spec.ts` → "the form is locked while the review is open, and Back to editing unlocks it" | e2e |
| 3.8-h | The admin's refused apply of an agent preview returns its reasons, and the page reads the preview as used (HSA-323). | `tests/db/pending-preview.test.ts` → "gives the reasons when the admin's apply of an agent preview is refused (HSA-323)" | db |
| 3.8-i | Discarding an agent preview is one conditional write, and refuses a preview that is not open (HSA-323). | `tests/db/pending-preview.test.ts` → "discards an open preview in one write, and refuses to discard one that is not open (HSA-323)" | db |
| 3.8-j | A save that changes an address returns its preview and writes nothing until the preview is applied (HSA-323). | `tests/db/review-step.test.ts` → "returns the preview of a save that changes an address, and writes nothing until it is applied" | db |
| 3.8-k | The show editor reads the band's members on the show's date, with their instruments or defaults, and never a member off the dates (HSA-233). | `tests/db/show-editor.test.ts` → "reads the band's members on the show's date, with their instruments or defaults, and not those off the dates" | db |
| 3.8-l | A draft saves an absence and a guest with instruments in one changeset; a set-level guest on a new set saves with the set (HSA-233). | `tests/db/show-editor.test.ts` → "saves an absence and a guest with instruments in one changeset, and reads them back" | db |
| 3.8-m | A click marks a member absent, a second click takes it back; a guest gets the default instruments, and can change them (HSA-233). | `src/lib/shows/draft-lineup.test.ts` → "copies the default instruments into a guest, and lets the user change them" | unit |
| 3.8-m2 | A stored present entry clicked absent and back is unchanged, never deleted; the same instruments in another order are no change (HSA-233). | `src/lib/shows/draft-lineup.test.ts` → "switches a stored present entry to absent and back, with no change and no delete" | unit |
| 3.8-n | A draft kept before the lineup existed opens with its lineup filled from the stored show (HSA-233). | `src/lib/shows/draft-lineup.test.ts` → "opens a draft kept before the lineup existed, with the lineup filled from the stored show" | unit |
| 3.8-o | The lineup section works in the browser at phone, tablet and desktop widths: absent, guest with default instruments, set guest, one save (HSA-233). | `tests/e2e/admin-show-lineup.spec.ts` → "marks a member absent and adds a guest to the show and to a set, then saves them in one change" | e2e |
| 3.8-p | A song inherits the band's members, less the show's absences, plus the guests of the show and of the set (HSA-234). | `src/lib/membership/inherited.test.ts` → "drops a member absent at the show or the set, and adds the guests of both" | unit |
| 3.8-q | A row's chips show only the exceptions: a guest, a guest who sings, a member not on the song, a lead vocal; the plain lineup shows none (HSA-234). | `src/lib/shows/draft-vocals.test.ts` → "shows only the exceptions: a guest, a guest who sings, a member not on the song, a lead vocal" | unit |
| 3.8-r | A blank lead makes no vocal entry; a person makes a LEAD entry; harmony and backing are separate entries (HSA-234). | `src/lib/shows/draft-vocals.test.ts` → "changes, then removes, a stored lead; harmony and backing are separate entries" | unit |
| 3.8-s | A draft saves a "not on this song", a guest and a lead vocal in one changeset, and leaves a passage-level vocal entry alone (HSA-234). | `tests/db/show-editor.test.ts` → "saves a 'not on this song', a guest and a lead vocal in one changeset, and leaves an unchanged passage-level vocal entry alone" | db |
| 3.8-t | The entries of a song made in the same save wait for the song (HSA-234). | `tests/db/show-editor.test.ts` → "saves the entries of a song made in the same save" | db |
| 3.8-u | "Who played and sang" works in the opened row at phone, tablet and desktop widths: not on this song, guest, lead vocal, chips, one save (HSA-234). | `tests/e2e/admin-show-lineup.spec.ts` → "marks a member not on the song, adds a guest and a lead vocal, shows only the exceptions as chips, and saves them in one change" | e2e |
| 3.8-v | The show editor names the shows just before and after in the one show order, a private one too, with the slug and ID; none at the ends (HSA-336). | `tests/db/show-editor.test.ts` → "names the shows before and after in the show order, a private one too, with the slug and ID" and "has no previous or next show at the ends of the archive, and no slug when the show has none"; `tests/db/show-order.test.ts` → "gives the shows just before and after a show, none at the ends, and keeps to the shows asked for (S15)" | db |
| 3.8-w | The header's links open the shows before and after with the draft kept; the slug and ID copy; rows come from "Add a row", Shift+Enter and "+", and the old add-a-segment form is gone (HSA-336). | `tests/e2e/admin-show-header.spec.ts` → "links the shows before and after, copies the slug and ID, and keeps the draft across them" | e2e |
| 3.8-x | "Sung by" adds a singer who is not known, sets, changes and clears a singer's passage, description and delivery, and keeps one lead of the whole row (HSA-353). | `src/lib/shows/draft-vocals.test.ts` → "adds a singer who is not known…", "sets, changes and removes a singer's passage, description and delivery", "keeps one lead of the whole row…" | unit |
| 3.8-y | A singer's scope and delivery, and an unknown singer, save through the agent's path, reload, change and go; a scope note is trimmed on every path (HSA-353). | `tests/db/editor-mcp-sync.test.ts` → "a singer who is not known, a singer's passage or description and a singer's delivery save, reload, change and go" | db |
| 3.8-z | The "Sung by" table in the opened row: unknown singer, passage, description, delivery, review, save, reload, change and remove (HSA-353). | `tests/e2e/admin-show-singers.spec.ts` → "adds an unknown singer and a person with a passage, a description and a delivery; saves, reloads, changes and removes them" | e2e |
| 3.8-ab | What was sung, in the opened row: a variant tick of the words version, the passages covered filled in, reordered and left out, a plain passage made in the same save, and a rendition with only a description; a passage a rendition names lets go of it first (HSA-372). | `src/lib/shows/draft-lyrics.test.ts` → "ticks and unticks a variant…", "removes an entry as left out…", "makes a plain passage on first use…", "needs a description…" | unit |
| 3.8-ac | Ticks, passages covered and renditions save in one change, reload with no change, and Undo takes them back (HSA-372). | `tests/db/show-editor.test.ts` → "words and notes (HSA-372)" | db |
| 3.8-ad | The agent's ticks, passages and renditions reload in the editor; a tick of another version's variant and a rendition with no description are refused on both routes (HSA-372). | `tests/db/editor-mcp-sync.test.ts` → "the agent's ticks, passages covered and renditions reload in the show editor…" | db |
| 3.8-ae | The Words & notes band in the browser: tick, fill, leave out, new passage, Alt ↑, rendition, review, save, reload, and leave out a passage a rendition names (HSA-372). | `tests/e2e/admin-show-words.spec.ts` | e2e |
| 3.8-aa | Remove, add another lead, remove it and add the first again is no change; keeping or adding a removed lead is refused while another lead of the whole row stands; a blank description counts as the whole row, as the save does (HSA-353). | `src/lib/shows/draft-vocals.test.ts` → "removing the lead, adding another…", "refuses a second lead of the whole row when a removed lead…", "counts a description left empty as the whole row…" | unit |
| 3.8-af | A source made in the cite form is created once, before the citation that needs it; the change is listed once for one typed title, and none for a removed citation (HSA-407). | `src/lib/shows/draft-panels.test.ts` → "gives two citations with one typed title one New source change, before the citations", "gives none for a removed citation, and none for a stored source"; `tests/db/new-source.test.ts` → "makes the source once, keyed from its title, and the citation points at it", "rolls the source back with the citation when the save fails", "refuses a blank title" | unit, db |
| 3.8-ag | A secondhand citation shows its source and the person who relayed it on the Changes page and on the public page (HSA-407). | `tests/e2e/admin-cite-secondhand.spec.ts` → "cites a date from a new source relayed by a new person, and shows both once saved" | e2e |
| 3.8-ah | Two new sources or people made in two open forms of one editor session never share a placeholder ID (HSA-407). | `src/lib/records/new-records.test.ts` → "gives two titles made in two open forms two IDs, though the draft holds neither" | unit |
| 3.8-ai | Escape in a partly filled add form closes the list or the modal and keeps the entries; only Cancel discards them (HSA-407). | `tests/e2e/admin-cite-secondhand.spec.ts` → "Escape keeps the entries of a partly filled add form, and only Cancel discards them" | e2e |
| 3.8-aj | A box that picks a record never offers a list for older text: the shared hook returns an answer only for the text now in the box (HSA-421). | `src/components/ui/use-suggestions.test.tsx` → "offers no old answer once the text has changed, and offers the new one when it arrives" | unit |
| 3.8-ak | The note finder "Attach a note from elsewhere" lists nothing for a short text, narrows from two notes to one as you type, and a pick attaches the note (HSA-421). | `tests/e2e/admin-show-panel-fields.spec.ts` → "sets a mention's date and note, an entry's footer, and attaches a note from elsewhere, in one save" | e2e |
| 3.8-al | In a setlist row's title field, ↓ and Enter typed straight after more text pick from the list of the new text (HSA-421). | `tests/e2e/admin-show-title-field.spec.ts` → "↓ and Enter typed straight after more text pick from the list of the new text, not an older one" | e2e |

## 4.0 Lists and the page frame

The list kit (`src/lib/lists/`, `src/components/ui/list/`) and the record-page frame
(`src/components/ui/record/`). The frame has no rule of its own to test at the unit level: the
browser smoke rows for the band, person, place and song pages load it.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.0-a | A page past the end shows the last page; an empty list has one page. | `src/lib/lists/lists.test.ts` → "cuts the last page for a page past the end, and gives an empty list one page" | unit |
| 4.0-b | A default value stays out of a list's address, so the plain view is the list's path. | `src/lib/lists/lists.test.ts` → "leaves every default value out of an address, in the order of the defaults" | unit |
| 4.0-c | Only a view with no search and no filter is indexed; a sort or a page does not matter. | `src/lib/lists/lists.test.ts` → "indexes a sorted or paged view, never a searched or filtered one" | unit |
| 4.0-d | A repeated query key gives its first value; a bad value falls back to the default. | `src/lib/lists/lists.test.ts` → "reads the first value of a repeated key, and page 1 for a bad page number" | unit |
| 4.0-e | Public pages never read the session: no public route, frame or footer imports a module that reaches `@/lib/current-user`, `@/auth` or `next-auth`, directly or through other modules (architecture 6.4). One exception: the show page's import of `sources-access.ts`, for `?view=sources` only (HSA-419). | `src/app/(public)/no-session.test.ts` → "never reach the session: no public page, frame or footer imports a module that reads it, but the one allowed exception" | unit |
| 4.0-f | The menu and the sitemap link a list page only when it has a public record, and a guide page only when it is public with a body. | `tests/db/menu.test.ts` → "links a list page once it has a public record, and not for a private record" and "lists a guide page set public in the menu and the sitemap, and drops it when set private" | db |
| 4.0-g | The menu and the sitemap read the same check (`pagesWithContent`). | `tests/db/menu.test.ts` → "is the one check that the menu and the sitemap read" | db |
| 4.0-h | A link to a record type whose page is not built is plain text: `pathFor` gives null. | `src/lib/data/addresses/paths.test.ts` → "gives no link for a type whose page is not built, or a record with no slug" | unit |
| 4.0-i | The "Edit" link is not in a public page's server HTML; an admin sees it after load, linking to the record's editor (HSA-44). | `tests/e2e/public-edit-link.spec.ts` → "is not in the server HTML, and an admin sees it after load" | e2e |
| 4.0-j | Every band theme has bg, bar, bar2, border, ink and sing; ink and sing reach 4.5:1 and bar, bar2 and border 3:1, with bg and with white (HSA-377). | `src/app/band-colors.test.ts` → "gives %s every color with enough contrast" | unit |
| 4.0-k | No file in `src/` uses the default serif utility; headings use `font-display` only (HSA-377). | `src/app/band-colors.test.ts` → "is never used through the default serif utility in src/" | unit |
| 4.0-l | The heading serif loads from the app's own origin, at 1440 px and 390 px (HSA-377). | `tests/e2e/public-theme.spec.ts` → "loads the heading serif from the app's own origin at ${width} px" | e2e |
| 4.0-m | Stage talk and words as heard render in the sans (HSA-377). | `tests/e2e/public-theme.spec.ts` → "stage talk and words as heard are in the sans at ${width} px" | e2e |
| 4.0-n | At 1440 px the header shows the logo (a link home), the menu and the wide search box; every image has its size set, and no image or font comes from another host (HSA-380). | `tests/e2e/public-frame.spec.ts` → "at 1440 px the header shows the logo, the menu and the wide search box; images and fonts are the app's own" | e2e |
| 4.0-o | Below 1024 px the menu button opens the same links; Escape closes the menu and puts focus back on the button (HSA-380). | `tests/e2e/public-frame.spec.ts` → "at 390 px the menu button opens the same links, and Escape closes the menu and returns focus" | e2e |
| 4.0-p | The menu marks the page you are on and the pages under it, never a page whose address only starts the same (HSA-380). | `src/components/ui/site-nav.test.tsx` → "marks the page you are on, and a page under it, but not a page that only starts the same" | component |
| 4.0-q | The header box suggests as you type and Enter opens the results page (HSA-380). | `tests/e2e/search.spec.ts` → "the header box suggests as you type, Escape closes the list, and Enter opens the results page (HSA-380)" | e2e |
| 4.0-r | Under 640 px a data table's rows become blocks, each cell labelled with its column (HSA-380). | `src/components/ui/shared-parts.test.tsx` → "has a caption, one header per column, and labels each cell for the stacked phone layout" | component |
| 4.0-s | Public pages pass axe and have no sideways scroll at 1440 px and 390 px (`checkPage`, HSA-380). | `tests/e2e/public-frame.spec.ts` → "/ passes checkPage at both widths" (one test for each of the home, shows, songs and about pages) | e2e |
| 4.0-t | The show page's views are Compact (the plain address), Complete and Sources; any other `?view=` value is Compact (HSA-381). The Sources view is curator-only: the views list marks it, and the public hint leaves it out (HSA-419). | `src/lib/shows/show-views.test.ts` → "are Compact, Complete and Sources; any other ?view= value is the Compact view" | unit |
| 4.0-u | The old `?view=details` answers one 301 to `?view=complete`; `complete` and `sources` pass through (HSA-381). | `tests/db/addresses.test.ts` → "answers ?view=details with one 301 to ?view=complete, and lets ?view=complete and ?view=sources through" | db |
| 4.0-v | A show's breadcrumb ends on the ISO date as far as it is known (`headingDate`), with a range's end and the doubt in words (HSA-381, HSA-413). | `src/lib/data/wording/shows.test.ts` → "writes the ISO date as far as it is known, with a range's end and the doubt in words" | unit |
| 4.0-w | The pills under a show's heading give each incomplete reason, no count of songs, and never "Complete setlist" (HSA-381, HSA-413). | `src/lib/data/wording/shows.test.ts` → "give each incomplete reason once, no count of songs, and never claim a complete setlist" | unit |
| 4.0-x | Each of the six band themes shows its bar colour in the hero, with the second line inside the bar (HSA-381). | `tests/e2e/public-show.spec.ts` → "each of the six band themes shows its bar colour, and its second line inside the bar" | e2e |
| 4.0-y | The show heading is the date once, in words (`publicDate`), in the heading serif, and the venue and town as links (HSA-381, HSA-413). | `tests/e2e/public-show.spec.ts` → "the header: the date once, in words, in the heading serif, and the venue and town as links" | e2e |
| 4.0-z | Who sang a setlist item is decided once (`singersOfItem`): Hunter keeps the plain title; another singer, two singers or an unnamed singer colour it (HSA-382). | `src/lib/shows/singers.test.ts` → "an unknown singer colours the title and reads as a singer who is not named" (with the other cases in the same file) | unit |
| 4.0-aa | The Performance notes give one entry per person who sang, each person's songs in setlist order, and never Hunter (HSA-382). | `src/lib/shows/performance-notes.test.ts` → "groups each person's songs in setlist order, across sets, and leaves Hunter out" | unit |
| 4.0-ab | A guest who only played gets no Performance notes card, on a song, in a set or at the whole show: a card stays only for someone who sang (HSA-382, HSA-418). | `src/lib/shows/performance-notes.test.ts` → "gives no card to a guest who only played, on a song, in a set or at the whole show (HSA-418)", "keeps the card of a guest who sang, with their instruments and part, and lists the fragments apart" | unit |
| 4.0-ac | The Compact setlist keeps "partial", "probable" and the tune as short words after the title; the other notes are in the Complete view (HSA-382). | `src/lib/shows/setlist.test.ts` → "keeps partial, probable and the tune as short words after the title; the rest is for the Complete view" | unit |
| 4.0-ad | A show with a guest singer gives that person's card and the coloured item, from the one show read (HSA-382). | `tests/db/public-show.test.ts` → "gives a guest singer a card with the song and colours that item; a guest who only played gets no card" | db |
| 4.0-ae | A guest-sung title is in the singer colour with "(sung by …)" in its accessible name; no title is underlined until hover or focus; the Compact view passes `checkPage` (HSA-382). | `tests/e2e/public-show.spec.ts` → "Compact: a guest-sung title is in the singer colour with '(sung by …)' in its name; no title is underlined until hover or focus; Performance notes name the singer" | e2e |
| 4.0-af | A coloured title always has an explanation: an unnamed singer gets a line naming the songs, even with no card and no fragment (HSA-382). | `src/lib/shows/performance-notes.test.ts` → "explains the colour when the only other singer is not named, and lists aborted songs with the fragments" | unit |
| 4.0-ag | An aborted song reads "X, stopped" in grey italics in the Compact setlist and is listed with the fragments as not counted (HSA-382). | `src/components/ui/show/setlist-view.test.tsx` → "shows an aborted song in grey italics as 'X, stopped'"; `src/lib/shows/performance-notes.test.ts` (same case as 4.0-af) | component, unit |
| 4.0-ah | The Compact view's cards sit beside the setlist from 1024 px; at 390 px the order is setlist, Performance notes, the cards (Statistics first), then Show notes and Stage talk (HSA-383). | `tests/e2e/public-show.spec.ts` → "Compact: at 390 px the cards come after Performance notes and before Show notes; at 1440 px they sit beside the setlist" | e2e |
| 4.0-ai | The cards of a rich show (no Statistics footnote, HSA-413): a recording's type badge with its full name for screen readers and "(opens another site)" on its links, every guest in Who played as "with X on guitar", with doubt ("possibly with X") and where they played ("on Song A"), each public source by name and a public contributor's credit, the citation (HSA-383); a signed-out reader sees no link to the Sources view (HSA-419). | `tests/e2e/public-show.spec.ts` → "Compact: the cards of a rich show (Statistics, Recordings with a badge, Who played, Sources and credits, the citation)"; `tests/db/public-show.test.ts` → "lists the members, then every guest with where they played: the show, the song, and the set", "puts a member marked a guest by hand among the guests", "gives a member with no instrument on the membership the instruments recorded for them on the show, set or segment, else the name alone"; `src/lib/shows/who-played.test.ts` → "adds the guests of a set and of a song after the show's lines, with where they played", "lists the places in setlist order: songs of Set 1 come before a guest's Set 2", "drops a song that its set covers, and keeps one that is less doubtful than its set", "names the doubt of each place, and of the whole line when every place is doubtful"; `src/lib/shows/sources-line.test.ts` → "names each public source and credits each public contributor once, in citation order" | e2e, db, unit |
| 4.0-aj | A show with no recordings has no Recordings heading; with no statistics or no citation, the cards say so; the sparse Compact view passes `checkPage` (HSA-383). | `tests/e2e/public-show.spec.ts` → "Compact: a sparse show has no Recordings heading, says it has no statistics and no source, and passes checkPage" | e2e |
| 4.0-ak | Words as heard are in curly quotes once; a guest singer's part reads "guest, possible" on their Performance notes card (a guest who only played has no card); a recording type has a full name (HSA-383). A guest's whole line is one wording, `guestLine`: instruments, where they played in setlist order, doubt on each doubtful place ("possibly on Song C", "possibly with" only when every place is doubtful), with no "(guitar), guest" form anywhere (HSA-418). | `src/lib/data/wording/show-page.test.ts` → "puts words as heard in curly quotes once", "writes a guest's whole line in one wording: instruments, doubt first, then where", "keeps the places in the order given and names the doubt of each place", "gives the parts around a name that may be a link"; `src/lib/shows/sources.test.ts` → "names the lineup's people in the Lineup claim, because the Sources view has no Who played card" | unit |
| 4.0-al | The Complete view's segment table has the columns No., What, Who and what, Gap and Notes, is as wide as the page column at 1440 px with the cards below it, and at 390 px every row is a block with no sideways scroll (HSA-384). A Gap cell is a bare number or a first-play label, never "Gap:" or "shows" (HSA-418). | `tests/e2e/public-show.spec.ts` → "Complete: the segment table is as wide as the page column at 1440 px; at 390 px every row is a block and nothing scrolls sideways" | e2e |
| 4.0-am | The Sources view starts with the claims card and its evidence, then the source notes; it has no Who played heading, and its Lineup claim names the people (HSA-384). It is for a signed-in admin only (HSA-419). | `tests/e2e/public-show.spec.ts` → "Sources: the claims card with the evidence comes first, then the source notes; no Who played heading"; `src/lib/shows/sources.test.ts` → "names the lineup's people in the Lineup claim, because the Sources view has no Who played card" | e2e, unit |
| 4.0-an | The Sources view, its tab and its links are for a signed-in admin only (HSA-419). The tab and links come from `CuratorOnly` and `SourcesViewLink` after `/api/viewer` answers; the page holds only the slug. `?view=sources` calls `mayViewSources`, and a reader who may not gets the Compact view with status 200. | `src/lib/shows/show-views.test.ts` → "are Compact, Complete and Sources; any other ?view= value is the Compact view" | unit |
| 4.0-ao | Signed out: no Sources tab, no link to it, and `?view=sources` shows the Compact view with the Compact tab current (HSA-419). | `tests/e2e/public-show.spec.ts` → "signed out: no Sources tab and no link to it, and ?view=sources shows the Compact view" | e2e |
| 4.0-ap | Signed in as an admin: the link, the tab and the Sources view work (HSA-419). | `tests/e2e/public-show.spec.ts` → "signed in: the link, the tab and the Sources view work" | e2e |

## 4.1 Work editor (HSA-312)

The work editor (`/admin/works/[id]`): a skeleton of plain forms. It saves through the one
shared save (3.1) and adds no write rule of its own. These rows are the rules the editor owns.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.1-a | The editor sends only the fields that changed, with the work's `rev`; no change sends nothing. | `src/lib/works/work-edits.test.ts` → "sends only the fields that changed, with the work's rev" | unit |
| 4.1-b | One list of names makes the three stored lists: each shown name is also an other name; match spellings stay apart (item 142). | `src/lib/works/work-edits.test.ts` → "keeps each shown name among the other names, and spellings apart (item 142)" | unit |
| 4.1-c | A work is written for a band or a person, not both; a credit needs a person. | `src/lib/works/work-edits.test.ts` → "refuses a work written for a band and a person, and a credit with no person" | unit |
| 4.1-d | A removed note goes with its attachment, and stays when another record uses it. | `src/lib/works/work-edits.test.ts` → "deletes a removed note with its attachment, and keeps a note that another record uses" | unit |
| 4.1-e | Every part of a work saves in one change, and the editor reads it back the same; the page text is saved with the shared record. | `tests/db/work-editor.test.ts` → "saves every part of a work in one change, and reads it back the same" | db |
| 4.1-f | One undo reverses a whole editor save. | `tests/db/work-editor.test.ts` → "undoes the change as one" | db |
| 4.1-g | A save of a work that changed since the form opened writes nothing. | `tests/db/work-editor.test.ts` → "returns both versions when the work changed since the form opened" | db |
| 4.1-i | A credit covers the whole work (work only), one version (version only) or one passage (work and passage); a changed choice is an update. | `src/lib/works/work-edits.test.ts` → "writes one shape for each thing a credit covers, and an update when the choice changes" | unit |
| 4.1-j | A stored version credit and passage credit load in the editor and save back unchanged. | `tests/db/work-editor.test.ts` → "loads and saves back a version credit and a passage credit unchanged" | db |
| 4.1-h | The page loads without accessibility violations or sideways scroll, saves, and lists the change with Undo. | `tests/e2e/admin-work-editor.spec.ts` → "loads without violations, saves a change, and lists it with an Undo link" | e2e |

## 4.2 Person and band editors (HSA-313)

The person editor (`/admin/people/[id]`) and the band editor (`/admin/bands/[id]`): plain
forms on the one shared save (3.1) and the shared panel. They add no write rule of their own, except
that the shared save refuses a change to Robert Hunter's key. These rows are the rules they own.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.2-a | The person editor sends only the fields that changed, with the person's `rev`; no change sends nothing. | `src/lib/people/person-edits.test.ts` → "sends only the fields that changed, with the person's rev; no change sends nothing" | unit |
| 4.2-b | Other names are kept once, with no blank; a person needs a name and a key. | `src/lib/people/person-edits.test.ts` → "keeps each other name once, drops blank ones, and asks for a name and a key" | unit |
| 4.2-c | Only the default instruments that changed are created or deleted. | `src/lib/people/person-edits.test.ts` → "creates and deletes only the default instruments that changed" | unit |
| 4.2-d | The band editor sends only the fields that changed, with the band's `rev`; no change sends nothing. | `src/lib/bands/band-edits.test.ts` → "sends only the fields that changed, with the band's rev; no change sends nothing" | unit |
| 4.2-e | A new member and its instruments save together, by a ref. | `src/lib/bands/band-edits.test.ts` → "saves a new member and its instruments together, by a ref" | unit |
| 4.2-f | The membership certainty is an editable field of the member. | `src/lib/bands/band-edits.test.ts` → "makes the membership certainty editable: it is the only field of the update" | unit |
| 4.2-g | A removed member goes with its instruments, instruments first. | `src/lib/bands/band-edits.test.ts` → "deletes a removed member with its instruments first" | unit |
| 4.2-h | A member needs a person, and a member's dates must be valid. | `src/lib/bands/band-edits.test.ts` → "refuses a member with no person and a date that is not a date" | unit |
| 4.2-i | Every field of a person saves in one change, reads back the same, and one undo reverses it. | `tests/db/person-band-editors.test.ts` → "saves every field of a person in one change, reads it back the same, and undoes it as one" | db |
| 4.2-j | The shared save refuses to change Robert Hunter's key, and to give his key to another person; his other fields still save. | `tests/db/person-band-editors.test.ts` → "refuses to change Robert Hunter's key, and to give his key to another person" | db |
| 4.2-k | A save of a person that changed since the form opened writes nothing. | `tests/db/person-band-editors.test.ts` → "returns both versions when the person changed since the form opened" | db |
| 4.2-l | The band, its members with dates, certainty and instruments save in one change, and one undo reverses it. | `tests/db/person-band-editors.test.ts` → "saves the band, its members with dates, certainty and instruments in one change, and undoes it as one" | db |
| 4.2-m | A member's certainty and instruments change, and a removed member leaves no instrument row. | `tests/db/person-band-editors.test.ts` → "changes a member's certainty and instruments, then removes the member" | db |
| 4.2-n | Both pages load without accessibility violations or sideways scroll, save, and list the change with Undo. | `tests/e2e/admin-person-band-editors.spec.ts` → "the person editor loads without violations, saves a change, and lists it with an Undo link" and "the band editor loads without violations, saves a change, and lists it with an Undo link" | e2e |
| 4.2-o | The band form shows a message for a member with no person. | `tests/e2e/admin-person-band-editors.spec.ts` → "a member with no person is refused with a message" | e2e |

## 4.3 Place and source editors, event kinds (HSA-314)

The place editor (`/admin/places/[id]`) and the source editor (`/admin/sources/[id]`):
plain forms on the one shared save (3.1) and the shared panel. A place that would sit inside itself
is refused by save rule 19, and a linked source keeps its title and date by rule 22 (both kept in
section 3.2). These rows are the rules the editors own.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.3-a | The place editor sends only the kind and the parent that changed, with the place's `rev`; no change sends nothing. | `src/lib/places/place-edits.test.ts` → "sends only the kind and the parent that changed, with the place's rev; no change sends nothing" | unit |
| 4.3-b | A name is renamed with its own `rev` and a new name goes after the latest. | `src/lib/places/place-edits.test.ts` → "renames a name with its own rev, and adds a name after the latest one" | unit |
| 4.3-c | A removed name is deleted with its `rev`; a place with no name, or a blank name, is refused. | `src/lib/places/place-edits.test.ts` → "deletes a removed name with its rev, and refuses a place with no name or a blank name" | unit |
| 4.3-d | The source editor sends only the fields that changed, with the source's `rev`. | `src/lib/sources/source-edits.test.ts` → "sends only the fields that changed, with the source's rev; no change sends nothing" | unit |
| 4.3-e | A source linked to Zotero never sends its title, date or creators. | `src/lib/sources/source-edits.test.ts` → "never sends the title, the date or the creators of a source linked to Zotero" | unit |
| 4.3-f | A source needs a title and a key; each content needs a work and whole numbers. | `src/lib/sources/source-edits.test.ts` → "asks for a title, a key, and a work and a whole number in each content" | unit |
| 4.3-g | Content rows are created, updated and deleted, each update with its own `rev`. | `src/lib/sources/source-edits.test.ts` → "creates, updates and deletes content rows, each update with its own rev" | unit |
| 4.3-h | A changed creator is a create at a new position and a delete, with no `rev`. | `src/lib/sources/source-edits.test.ts` → "changes a creator by a create at a new position and a delete, with no rev, because a creator has none" | unit |
| 4.3-i | The place's kind, parent and names save in one change, read back the same, and one undo reverses them. | `tests/db/place-source-editors.test.ts` → "saves the kind, the parent and the names in one change, reads them back, and undoes them as one" | db |
| 4.3-j | A place cannot sit inside itself at any depth: the save refuses it and writes nothing. | `tests/db/place-source-editors.test.ts` → "refuses a place that would sit inside itself, at any depth, and writes nothing" | db |
| 4.3-k | A name no show uses is removed; a name a show uses is refused. | `tests/db/place-source-editors.test.ts` → "removes a name no show uses, and refuses to remove a name a show uses, in plain words" | db |
| 4.3-l | A save of a place that changed since the form opened writes nothing. | `tests/db/place-source-editors.test.ts` → "returns both versions when the place changed since the form opened" | db |
| 4.3-m | Every field of an unlinked source saves in one change, reads back the same, and one undo reverses it. | `tests/db/place-source-editors.test.ts` → "saves every field of a source with no Zotero link in one change, reads it back, and undoes it as one" | db |
| 4.3-n | A creator changes by a new row at the end, and is removed. | `tests/db/place-source-editors.test.ts` → "changes a creator by a new row at the end, and removes one" | db |
| 4.3-o | A linked source keeps title, date and creators read-only, saves its other fields, and the save refuses a forced title. | `tests/db/place-source-editors.test.ts` → "keeps the title, the date and the creators of a source linked to Zotero read-only, and saves its other fields" | db |
| 4.3-p | The place and source pages load without accessibility violations or sideways scroll, save, and list the change with Undo. | `tests/e2e/admin-place-source-editors.spec.ts` → "the place editor loads without violations, saves a name, and lists the change with an Undo link" and "the source editor loads without violations, saves a title and a creator, and lists the change with an Undo link" | e2e |
| 4.3-q | The place form shows a message for a place with no name; a linked source shows no title box; an unknown source ID is a 404. | `tests/e2e/admin-place-source-editors.spec.ts` → "the place editor refuses a place with no name, with a message", "a source linked to Zotero shows its title and date as read-only", "an unknown source ID is a 404" | e2e |
| 4.3-r | The list pages offer event kinds and no show-group kinds (item 147). | `src/lib/lists/lists.test.ts` → "has a page for event kinds and none for show-group kinds (item 147)" | unit |
| 4.3-s | The extracted text is sent for a linked source too, as typed; a text over the cap is refused. | `src/lib/sources/source-edits.test.ts` → "sends the extracted text for a linked source too, as it is typed, and refuses a text that is too long" | unit |
| 4.3-t | A source linked to Zotero saves its extracted text, an undo brings the old text back, and an empty text saves as none (item 150). | `tests/db/place-source-editors.test.ts` → "saves the extracted text of a source linked to Zotero, and an undo brings the old text back (item 150)" | db |
| 4.3-u | An agent may propose the extracted text of a linked source through preview and apply; a text over the cap is refused (item 150). | `tests/db/agent-changes.test.ts` → "lets an agent propose the extracted text of a linked source, and refuses a text that is too long (item 150)" | db |
| 4.3-v | The up and down moves on the content rows number the rows in the new order and skip removed rows; the save writes the new order. | `src/lib/sources/content-order.test.ts`; `tests/db/place-source-editors.test.ts` → "orders the contents with the moves of the form" | unit, db |
| 4.3-x | A linked source's page has the "Text (private)" section, its text saves, and the content rows have move buttons. | `tests/e2e/admin-place-source-editors.spec.ts` → "a source linked to Zotero keeps an editable private text, which saves", "the contents move up and down" | e2e |
| 4.3-w | The extracted text of a public source, cited by every public show, never leaves through a public read: the leak test finds the text by its value. | `tests/db/realistic-archive.test.ts` → "shows no private record and no private field on any page" (the source in `tests/support/realistic-seed.ts`) | db |

## 4.4 The address of a record's editor (HSA-324)

The editor of a record is at `/admin/<kind>/<id>` for works, people, bands, places, sources and
shows. The old `/edit` address redirects to it. There is no read-only summary page.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.4-a | The old `/edit` address of each kind answers with one permanent redirect to the bare address. | `tests/e2e/admin-record-address.spec.ts` → "the old /edit address redirects permanently to the bare address, for every kind" | e2e |
| 4.4-b | The show editor loads at the bare address, the old address leads to it, and an unknown ID is a 404. The other kinds load at the bare address in their own specs (4.1-4.3). | `tests/e2e/admin-record-address.spec.ts` → "the show editor loads at the bare address, and an unknown ID is a 404" | e2e |
| 4.4-c | No admin link points at `/edit`. | `src/app/admin/record-address.test.ts` → "point at the bare address of a record, never at /edit" | unit |

## 4.5 A work's lyric page (HSA-369)

The lyric page (`/admin/works/<id>/lyrics`): a work's versions on the one shared save (3.1),
the shared panel and the server draft (3.8). It adds rule 33 (3.2: a version in use is not deleted); rule 27 (3.2)
keeps where a version's words are taken from. These rows are the rules the page owns.

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.5-a | A new version is a create with its key as `ref`, and the standard version that names it comes after it. | `src/lib/lyrics/draft.test.ts` → "makes a new version with a ref, and the default points at that ref after it" | unit |
| 4.5-b | A version sends only the facts that changed; set back, it is no change. | `src/lib/lyrics/draft.test.ts` → "updates only the facts that changed; set back, it is no change" | unit |
| 4.5-c | A deleted version goes with its parts after the standard is cleared; its based-on entries go with it, and Undo in the draft brings all back. | `src/lib/lyrics/draft.test.ts` → "deletes a stored version with its parts, after the default is cleared; its based-on entries go with it, and Undo brings all back" | unit |
| 4.5-d | A version with a row, a place or a variant cannot be deleted; the page says why. | `src/lib/lyrics/draft.test.ts` → "says what keeps a version: rows, places and variants"; `tests/e2e/admin-lyrics-versions.spec.ts` → "a version a row uses cannot be deleted, with the reason; another is deleted in the draft and brought back" | unit, e2e |
| 4.5-e | Every field of a version, the standard choice and a based-on entry save and read back the same. | `tests/db/lyrics-editor.test.ts` → "makes a words version with every field and the standard choice, a tune version and a based-on entry; all show again after a reload" | db |
| 4.5-f | History lists each save of the versions, a deleted version's too, and Undo brings it back. | `tests/db/lyrics-editor.test.ts` → "edits a version, changes the standard, and deletes the standard version; History lists each save and Undo brings the version back" | db |
| 4.5-f2 | History lists a save that only removes a based-on entry, and one that only adds a citation (basis, citation, note and reference items are matched by the stored before and after). | `tests/db/lyrics-editor.test.ts` → "History lists a save that only removes a based-on entry, and one that only adds a citation" | db |
| 4.5-g | The draft and the agent give the same rows for the same version edit. | `tests/db/editor-mcp-sync.test.ts` → "the same version edit gives the same rows through the lyric page's draft and through the agent (HSA-369)" | db |
| 4.5-h | The page reads in a fixed number of queries. | `tests/db/lyrics-editor.test.ts` → "reads the page in a fixed number of queries, whatever the number of versions" | db |
| 4.5-i | The page loads without accessibility violations; a new version saves through the review, which says rows keep their words version; × buttons are found by name. | `tests/e2e/admin-lyrics-versions.spec.ts` → "the work editor links it; it loads without violations; a new version based on another, made the standard, saves and can be undone" | e2e |

### Places and passages (HSA-370)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.5-j | Code proposes the labels: by role and first sung order in the standard version; a single chorus, refrain or bridge has no number; a passage with no role, "other", or not placed keeps its label; only changes are returned. | `src/lib/lyrics/labels.test.ts` → "removing a verse renumbers the verses after it, and returns only the labels that change", "a single chorus is 'chorus'; …", "a passage with no role, with the role 'other', or not placed in the standard version keeps its label" | unit |
| 4.5-k | The review lists the proposed labels as one change, "Labels: verse 7 to verse 12 become verse 6 to verse 11", before anything is renamed; opening the page proposes nothing. | `src/lib/lyrics/labels.test.ts` → "relabelWords"; `src/lib/lyrics/draft-places.test.ts` → "removing a verse's place renumbers the verses after it in one change, listed before anything is renamed", "opening the page proposes nothing: …" | unit |
| 4.5-l | A place's words, stanza mark and passage update; insert, remove, reorder, split (with the one question when the passage sits at two places) and join; a new passage is made before the place that names its ref. | `src/lib/lyrics/draft-places.test.ts` → "places in the draft" | unit |
| 4.5-m | A reorder never moves a place onto a position another place holds, so the save and its Undo both run (the position is unique in a version). | `src/lib/lyrics/draft-places.test.ts` → "reorders with Alt ↑ / Alt ↓ and by drag; …"; `tests/db/lyrics-editor.test.ts` → "reorders and removes places with the labels that follow; one Undo puts the order and the labels back" | unit, db |
| 4.5-n | The relabel builder (`relabelEdits`, the MCP `relabel_passages`) renames by role and order, and Undo brings the old labels back. | `tests/db/lyrics-editor.test.ts` → "the relabel builder renames by role and order, and Undo brings the old labels back" | db |
| 4.5-o | A passage that a row uses is greyed out on the page with the rows listed by show date, band and song, linked, and the save refuses its delete in the same words (rule 32). | `tests/db/lyrics-editor.test.ts` → "a passage that a row uses: …"; `tests/db/editor-mcp-sync.test.ts` → "a passage that a row uses: the lyric page's greyed-out delete and the agent's refusal say the same words (HSA-370)" | db |
| 4.5-p | The draft and `relabel_passages` propose the same labels and leave the same passages. | `tests/db/editor-mcp-sync.test.ts` → "relabelling: the lyric page's draft and the agent's relabel_passages propose the same labels and leave the same passages (HSA-370)" | db |
| 4.5-q | The page reads its places and passages in a number of queries that does not grow with them. | `tests/db/lyrics-editor.test.ts` → "reads the page in a fixed number of queries, whatever the number of places and passages" | db |
| 4.5-r | In the browser: places with their words, ×, Alt ↓, the entry ⋯ (insert, split), the passage panel with "Where it is used" and the greyed-out delete; no accessibility violations. | `tests/e2e/admin-lyrics-places.spec.ts` | e2e |

### Promoting variants into a version (HSA-375)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.5-s | The new version is filled from the old one with each promoted variant's words at its passage, based on it, from his performances, cited by recording; nothing touches the old version, its variants or the standard. | `src/lib/lyrics/promote.test.ts` → "fills the new version from the old one, …" | unit |
| 4.5-t | A full row moves and loses the promoted ticks; a row that misses a tick, or ticks another variant, is partial and stays by default; "move" needs a rendition for each passage where he sang the old words, and loses the other ticks. | `src/lib/lyrics/promote.test.ts` → "moves a full row: …", "lists a row that misses a tick as partial, …", "lists a row with an extra tick as partial; …", "refuses a choice for a row that has none to make, …" | unit |
| 4.5-u | A passage a variant leaves out gets no place; two variants that give one passage different words need a choice; the promoted variants stay on the old version. | `src/lib/lyrics/promote.test.ts` → "gives a passage a variant leaves out no place, …", "needs a choice when two variants …", "keeps the promoted variants on the old version, …" | unit |
| 4.5-v | Through the agent: the rows are repointed, ticks removed or kept, renditions made, the standard unchanged, and one Undo restores exactly; 40 rows are one changeset and one edit for the cap; the refusals; the MCP plan with no choices. | `tests/db/promote-variants.test.ts` | db |
### Variants (HSA-371)
| 4.5-s | A declared variant is a create with its key as `ref`; its passage lines (changed, added, left out) point at that `ref`, and a new passage made for "Added" is created first. A line with no passage, one passage named twice, or a variant with no name stops the save. | `src/lib/lyrics/draft-variants.test.ts` → "declares a variant with a changed passage, …", "refuses a variant with no name, a line with no passage, and one passage named twice" | unit |
| 4.5-t | A stored variant's facts and its move are one update; "Left out" clears the words; a removed line is deleted before any new line is made; a deleted variant goes with its parts, and Undo in the draft is no change. | `src/lib/lyrics/draft-variants.test.ts` → "edits a stored variant: …", "deletes a stored variant with its parts; …" | unit |
| 4.5-u | While a row ticks a variant, its version picker is locked with the reason ("1 row uses it") and its delete is greyed out with the rows listed, in the save's words (rules 29 and 35); a passage that a variant of the draft names waits for its delete. | `src/lib/lyrics/draft-variants.test.ts` → "locks the version and greys out the delete while rows tick the variant, …", "a passage a variant of the draft names waits for its delete; …"; `tests/db/lyrics-editor.test.ts` → "a variant that a row ticks: …" | unit, db |
| 4.5-v | A variant and its passages save, read back the same, show in History, and Undo reverses each save (declare, move, delete). | `tests/db/lyrics-editor.test.ts` → "declares, edits, moves and deletes a variant and its passages; each save shows again after a reload and can be undone" | db |
| 4.5-w | A variant the agent makes loads on the page; the page's move and delete send the agent's edits, and both routes are refused in the same words while a row ticks it. | `tests/db/editor-mcp-sync.test.ts` → "a variant the agent makes loads on the lyric page; …" | db |
| 4.5-x | In the browser: "+ Declare a variant", its passage lines, "Used at" linked to the row, the locked version picker, the greyed-out and the working delete, and `?declare=1`; no accessibility violations. | `tests/e2e/admin-lyrics-variants.spec.ts` | e2e |
| 4.5-x2 | Stored lines whose passages swap, or a line that takes the passage another line leaves, save with no passage named twice on the way: a line that takes another stored line's passage is deleted and made again, after the updates in place (HSA-374). | `src/lib/lyrics/draft-variants.test.ts` → "a swap of two stored lines' passages deletes both lines, then makes them again, …", "a line that moves to the passage another line leaves runs after that line's update; …" | unit |
| 4.5-x3 | "+ New passage" on a line makes a verse with the label code proposes; the line shows it in a field (HSA-374). | `src/lib/lyrics/draft-variants.test.ts` → "+ New passage on a line makes a verse with the label code proposes, which the line can change" | unit |

### A rendition made a variant (HSA-374)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.5-y | The variant takes the rendition's description, passage with how and words, first known from, origin with how sure, page text and public mark; the row ticks it; the citations (rendition aspects become variant aspects), notes and mentions move; the rendition goes; one Undo restores exactly. | `tests/db/rendition-to-variant.test.ts` → "makes the variant with the rendition's facts, …" | db |
| 4.5-z | A rendition that names which time adds "(the second time only)" to the description; a row with no words version needs one, which the row takes too; an existing variant of the same passage is used instead; the refusals. | `tests/db/rendition-to-variant.test.ts`; `src/lib/data/wording/rendition-variant.test.ts` | db, unit |
| 4.5-z2 | The lyric page's form and the agent's `rendition_to_variant` build the same edits, leave the same records, and refuse in the same words. | `tests/db/editor-mcp-sync.test.ts` → "a rendition made a variant: …" | db |
| 4.5-z3 | In the browser: the rendition's ⋯, the form filled in, the save, Undo from History; a row with no words version and "Use variant … instead"; no accessibility violations. | `tests/e2e/admin-lyrics-convert.spec.ts` | e2e |

### Promoting variants on the lyric page (HSA-376)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.5-z4 | The page sends the fields of `promote_variants`: the name, the recordings with their place, the standard only when asked, and a choice only for a moved row; a hand edit is marked and cleared when the words go back; a clash keeps any text; the tick bar counts with the planner's rule. The new version becomes the standard only when asked. | `src/lib/lyrics/promote-flow.test.ts`; `src/lib/lyrics/promote.test.ts` → "makes the new version the standard only when asked, …" | unit |
| 4.5-z5 | The page's flow and the agent's `promote_variants` with the same choices build the same edits, leave the same records, and refuse in the same words. | `tests/db/editor-mcp-sync.test.ts` → "a promotion: …" | db |
| 4.5-z6 | In the browser: tick three variants (the bar's counts), the new version with its marks and a hand edit, the review with one partial row moved with its rendition, the save, the rows after a reload, one Undo; opened from a show, the save goes back to the show and leaves its draft unsaved; no accessibility violations. | `tests/e2e/admin-lyrics-promote.spec.ts` | e2e |

## 4.6 SEO (HSA-397)

| # | Rule | Kept test | Level |
|---|---|---|---|
| 4.6-a | A public page's metadata has the title, the description, the canonical link and the Open Graph card from the one site origin; a page that is not indexed says `noindex, follow`. | `src/lib/seo/page-metadata.test.ts` | unit |
| 4.6-b | Each JSON-LD builder (show, setlist, song list, work, place, band, person, source, breadcrumb) leaves out an unknown or uncertain value, never writes it as false, and keeps a partial date partial. | `src/lib/json-ld.test.ts` | unit |
| 4.6-c | With JavaScript off, a show, a song and a year page carry their heading, a fact, the canonical link and the JSON-LD in the HTML; a plain request gets them too. | `tests/e2e/seo.spec.ts` → "with JavaScript off, a show, a song and a year page carry their content, canonical link and JSON-LD in the HTML" | e2e |
| 4.6-d | A missing record is a real 404; a renamed slug is one real 301 to the new address. | `tests/e2e/seo.spec.ts` → "a missing record is a real 404, and a renamed slug answers one real 301 to the new address" | e2e |
| 4.6-e | The JSON-LD of a show and a song page matches the visible page: the date, the place, the setlist, the sources, the breadcrumb, the song's name and credits; no private value and no lyric text. | `tests/e2e/seo.spec.ts` → "the JSON-LD of a show and a song page matches what the page shows" | e2e |
| 4.6-f | A month list is `noindex, follow`; the admin and the API send `X-Robots-Tag: noindex`; a show's Complete and Sources views carry the canonical link to the Show view; pages carry an Open Graph card. | `tests/e2e/seo.spec.ts` → "a month list and the admin are not indexed; …" | e2e |

## Browser smoke set

Each page type loads once in a real browser. Most of these tests also run the accessibility scan
and the sideways-scroll check. The leak test stays at the database level (2.2-a).

| Page type | Kept test |
|---|---|
| Home, about, contact, credits, shows that weren't, the removed page, the not-found page | `tests/e2e/public-site-pages.spec.ts` → "${path} has one h1, no violations and no sideways scroll" |
| Shows index (P2): years with counts, six groups, indexed; sitemap with year pages only | `tests/e2e/public-show-list.spec.ts` → "the shows index lists the years and the six groups, is indexed, and the sitemap has the year pages only" |
| Year, month and day lists (P3): year indexed, month and day `noindex, follow`; old addresses redirect; a real 404 | `tests/e2e/public-show-list.spec.ts` → "a year page lists the year by month; month and day lists are not indexed; other addresses are a 404" |
| Home: "today" is Pacific time; the address of each list | `src/lib/shows/show-list.test.ts` → "is the date in Pacific time, not New York time", "puts a year, month and day page under /shows" |
| Show page, Compact, Complete and Sources views (the Sources view is curator-only, HSA-419; the test signs in as an admin) | `tests/e2e/public-show.spec.ts` → "the Compact, Complete and Sources views pass checkPage at both widths, each with the canonical link to the plain address" |
| Song list | `tests/e2e/public-songs.spec.ts` → "the song list has no WCAG 2.2 AA violations and no sideways scroll" |
| Song page | `tests/e2e/public-songs.spec.ts` → "the song page has no WCAG 2.2 AA violations and no sideways scroll" |
| Song page (P10): the four facts, the credits and the lyrics link under the title; the link's name says it opens another site | `tests/e2e/public-songs.spec.ts` → "the four facts, the credits and the lyrics link sit under the title; the link says it opens another site" |
| Song page (P10): the performance table full width at 1440 px, rows as blocks at 390 px | `tests/e2e/public-songs.spec.ts` → "the performance table is full width at 1440 px, and its rows are blocks at 390 px with no sideways scroll" |
| Place list | `tests/e2e/public-places.spec.ts` → "the place list has no WCAG 2.2 AA violations and no sideways scroll" |
| Place pages | `tests/e2e/public-places.spec.ts` → "the place pages have no WCAG 2.2 AA violations and no sideways scroll" |
| Place page (P13): a town lists its venues; its shows in a table with a venue column, which a venue page leaves out | `tests/e2e/public-places.spec.ts` → "a town page lists its venues, and its shows in a table with the venue of each (P13)" |
| Band page (P13): the tiles, the members and the shows by year as cards | `tests/e2e/public-bands.spec.ts` → "a band page has its tiles, its members and its shows by year as cards (P13)" |
| Band list | `tests/e2e/public-bands.spec.ts` → "the band list has Hunter's own bands and the bands he sat in with, with counts" |
| Band and person pages | `tests/e2e/public-bands.spec.ts` → "the band and people pages have no WCAG 2.2 AA violations and no sideways scroll" |
| Person page (P12): the fact tiles and the appearances table full width at 1440 px, rows as blocks at 390 px | `tests/e2e/public-bands.spec.ts` → "the person page has fact tiles and an appearances table; its rows are blocks at 390 px with no sideways scroll" |
| People list | `tests/e2e/public-bands.spec.ts` → "the people list searches and sorts in the address, and has no WCAG violations" |
| Search | `tests/e2e/search.spec.ts` → "the search page has no WCAG 2.2 AA violations and no sideways scroll" |
| Old addresses: a real 301 (old records, the bare old indexes, the old numeric show address), 410 (the removed page, in the site frame) and 302; a real 404 with the not-found page | `tests/e2e/addresses.spec.ts` → "an old address gives one 301, a deleted record 410, a placeholder 302" |
| Feed | `tests/e2e/smoke.spec.ts` → "/rss.xml answers with a valid empty RSS feed" |
| robots.txt; `X-Robots-Tag: noindex` on admin responses | `tests/e2e/smoke.spec.ts` → "/robots.txt keeps crawlers out of the admin and the API, and every admin response says noindex" |
| Health check | `tests/e2e/smoke.spec.ts` → "health check reports ok" |
| Every admin page | `tests/e2e/admin-design.spec.ts` → "every admin page has no violations and no sideways scroll" |
| Admin sign-in page | `tests/e2e/admin-auth.spec.ts` → "the sign-in page offers Google and a passkey, and passes axe" |
| MCP endpoint | `tests/e2e/agent-mcp.spec.ts` → "tells a new client to read the import rules, serves them, and shows an edit at once" |

## Outside sections 2 and 3: proposed to keep

These tests prove no rule of sections 2 and 3, but each guards sign-in, security, the build or the
test setup. The ticket says to delete them. I propose to keep them; strike any row to delete it.

| Area | Kept test | Level |
|---|---|---|
| Auth: closed sign-up | `tests/db/auth.test.ts` → "refuses to create a user and writes no row" | db |
| Auth: tokens are stored only as a hash | `tests/db/auth.test.ts` → "stores only the hash" | db |
| Auth: a revoked token stops at once | `tests/db/auth.test.ts` → "refuses a revoked token at once" | db |
| Auth: wrong tokens are rate limited | `tests/db/auth.test.ts` → "limits wrong tokens for each client, then refuses even a valid one" | db |
| Auth: the last admin cannot be removed | `tests/db/auth.test.ts` → "refuses to remove the last admin" | db |
| Auth: Google must have verified the email | `src/lib/sign-in-policy.test.ts` → "refuses a Google account whose email Google did not verify" | unit |
| Auth: every admin page sends a signed-out visitor to sign in | `src/app/admin/admin-pages.test.ts` → "%s sends the visitor to sign in and reads no data" | unit |
| Auth: an action checks the role before it runs | `src/lib/actions.test.ts` → "refuses the wrong role and does not run the call" | unit |
| Auth: sign in with Google (fake) | `tests/e2e/admin-auth.spec.ts` → "a user an admin added signs in" | e2e |
| Auth: sign in with a passkey | `tests/e2e/passkey.spec.ts` → "a signed-in user adds a passkey, then signs in with it" | e2e |
| Security headers on every response | `tests/e2e/admin-auth.spec.ts` → "every response has the security headers" | e2e |
| An unknown error hides its details | `src/lib/errors.test.ts` → "hides the details of an unknown error and logs it" | unit |
| Structured data cannot close its script tag | `src/lib/data/wording/shows.test.ts` → "escapes < so a value cannot close the script tag" | unit |
| The CI speed check (architecture 6.6) | `tests/db/realistic-archive.test.ts` → "times every public page data load against the design's budgets" | db |
| One request renders a record page once: the record read runs once, not once per render pass | `tests/db/render-once.test.ts` → "the song page runs its record read once", "the show page runs its record read once" | db |
| Tests never touch a database whose name does not end in `_test` | `tests/support/assert-test-database.test.ts` → "refuses the dev, staging and production databases" | unit |
| The generated content model matches the schema | `scripts/content-model/content-model.test.ts` → "matches the Prisma schema (run `npm run db:content-model` after a schema change)" | unit |
| The module catalogue names real paths | `scripts/guardrails/catalogue.test.ts` → "names only paths that exist, and every row has a module and a check" | unit |
| The copy detector finds a new copy | `scripts/guardrails/copies.test.ts` → "fails on a planted copy that is not in the baseline" | unit |
| Lint: folder boundaries | `scripts/guardrails/lint-rules.test.ts` → "fails on a planted import from another type's folder" | unit |
| Lint: visibility and stats flags stay in their folders | `scripts/guardrails/lint-rules.test.ts` → "fails on isPublic and includeInStats outside their folders" | unit |
| Lint: date comparisons stay in the order module | `scripts/guardrails/lint-rules.test.ts` → "fails on a date-part comparison, range or sort" | unit |
| Lint: name sorts stay in the order module | `scripts/guardrails/lint-rules.test.ts` → "fails on a name sort outside the order folders (HSA-270)" | unit |
| Lint: raw SQL stays in the foundation folders | `scripts/guardrails/lint-rules.test.ts` → "fails on $queryRaw and Prisma.sql outside the foundation folders" | unit |
| The pull request description has the shared-modules line | `scripts/pr-body.test.ts` → "refuses to open a PR without the shared-modules line, before it calls GitHub" | unit |
| The agent run claims only a Ready ticket | `tests/support/claim-ticket.test.ts` → "stops the run, changing nothing, when the ticket is not Ready" | unit |
| The agent queue starts one run at a time | `tests/support/next-ready-ticket.test.ts` → "starts nothing when another ticket run is waiting or running" | unit |
| The reviewed list's mistakes are reported before an import | `scripts/import-legacy/name-fixes.test.ts` → "reports the mistakes that would make the import skip or misread a fix" | unit |

## Open points

1. **Rules with no test.** 19 rows above show "—" (27 after the pruning; the save-rules module filled eight). These stay
   untested.
2. **Tests of an old rule.** Four import tests asserted what the design has since replaced
   (the errata show, the two show-group tests and the private-show test). They are deleted.
3. **The legacy import** keeps 26 of its 88 database tests, three added since (3.7-g, 3.7-h, 3.7-al), and 6 helper
   unit tests (rows 3.7-a to 3.7-al). It keeps each test of a reviewed decision. The tests that only proved a mapping detail
   are deleted. Decision D12 will change the import.
4. **The leak test** stays at the database level, where it checks every public page's data load.
   No browser test checks a page's HTML for private text.
5. **Support files that no test imports** but a config uses stay:
   `tests/support/fake-google-server.ts` (started by `playwright.config.ts`).
6. **No component test is kept.** `npm run test:component` runs with `--passWithNoTests`.
7. **`docs/CONVENTIONS.md`** named some deleted tests. Where a rule has no kept test, the entry now
   says "unchecked: no kept test".
