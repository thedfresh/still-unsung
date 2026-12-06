import { nameFixesFrom } from "../../scripts/import-legacy/name-fixes";

// A small invented reviewed list for the legacy import test. The real list is private (it names
// old records); see scripts/import-legacy/name-fixes.ts.
export const TEST_NAME_FIXES = nameFixesFrom({
  SAME_PERSON: new Map([["dave freiberg", "David Freiberg"]]),
  BILL_ACTS: new Map([["jerry garcia band", { kind: "band", name: "Jerry Garcia Band" }], ["test co-bill act", { kind: "person", name: "Test Cobill Singer" }], ["test band", { kind: "band", name: "Test Band" }]]),
  // Review list 15 (item 129): the old flag on show 3 is about its date; segment 13's is "not on tape".
  // Review list 18: a tease before performance 9, and a quote sung after it by musician 2.
  // HSA-190: performance 13 is a medley split in two; the second song runs on from it.
  ADDED_SEGMENTS: new Map<number, object[]>([[13, [{ where: "after", song: 2, extent: "COMPLETE", joined: true }]], [15, [{ where: "after", song: 2, extent: "ABORTED", publicNote: "Stopped after a bar." }]], [9, [{ where: "before", song: 2 }, { where: "after", work: "air", delivery: "SUNG_A_CAPPELLA", by: 2, playedCertainty: "PROBABLE" }]]]),
  // HSA-193: set 1 is incomplete by its show's notes (the rule gives the reason); set 6 with a given reason.
  INCOMPLETE_SETS: new Map<number, true | string>([[1, true], [6, "reported"]]),
  // HSA-191: an event from a venue context with another kind, one renamed, and an edition whose
  // name drops its year. Item 147: an edition's lineup goes onto its one show; show 14 already has
  // a bill from its billing text; the reunion has two shows, so its lineup belongs to neither.
  VENUE_GROUPS: new Map<string, { name?: string; kind?: "ceremony" }>([["Songwriters Hall of Fame", { kind: "ceremony" }], ["Fete des Leus", { name: "Fête des Leus" }]]),
  FESTIVAL_EDITIONS: new Map([
    // The rally's lineup names the show's own band: it is on the bill once.
    ["Test Rally 1983", { kind: "rally" as const, events: [10], bill: ["test co-bill act", "test band"] }],
    ["Test Reunion 1993", { kind: "festival" as const, name: "Test Reunion: A Family Gathering", events: [11, 12], bill: ["test co-bill act"] }],
    ["Test Fair 1977", { kind: "festival" as const, events: [14], bill: ["jerry garcia band", "test co-bill act"] }],
  ]),
  // HSA-63: the context "Test Campus" in Testville gets its full name.
  CONTEXT_PLACES: new Map([["Test Campus|Testville", "Test Campus University"]]),
  // HSA-412: venue 6 gets a new name, a new town and two parents, one with another name. Venue 7 is not fixed.
  VENUE_FIXES: new Map([[6, { name: "Test Theatre", city: "Fixville", parents: [{ kind: "campus", name: "Test College", otherNames: ["TC"] }, { kind: null, name: "Test Arts Center" }] }]]),
  CONTENT_TYPES: new Map([[18, "Concert"]]),
  SHOW_TYPES: new Map([[18, "Studio Session"]]),
  SHOW_CERTAINTY: new Map([[3, { status: "CONFIRMED", date: "PROBABLE" }]]),
  // HSA-297: a fixed date (it clears the old written date), a status with a public note, two
  // labels, an extra old address, a band's display name, and fixes to two sets.
  SHOW_FIXES: new Map([
    [22, { dateYear: 1987, dateMonth: 3, dateDay: 4 }],
    [28, { status: "SPURIOUS", publicNote: "Probably a misdated tape of another show." }],
    [31, { publicNote: "Hunter did not perform at this show, according to an invented taper." }],
  ]),
  // HSA-400: show 31 was private on the old site; the import makes it public (item 127).
  SHOWS_WITHOUT_HUNTER: new Map([[31, "Invented: Hunter did not play, says a taper."]]),
  SHOW_LABELS: new Map([[23, "Early"], [24, "Late"]]),
  OLD_ADDRESSES: new Map([["/shows/e23-old", 23]]),
  BAND_NAMES: new Map([[2, { displayName: "Test Duo" }]]),
  // HSA-341: band 2's membership days are placeholders; band 98 is not in the old data.
  MEMBERSHIP_MONTHS: new Map([[2, "Invented placeholder days."], [98, "Invented band that does not exist."]]),
  // HSA-329: show 29 merges into show 30; then segment 33 moves before segment 31, with a private note.
  REVIEWED_ACTIONS: [
    { kind: "merge-show", loser: 29, survivor: 30 },
    { kind: "move-segment", performance: 33, before: 31, privateNote: "Invented note: the tape runs in this order." },
  ],
  SET_FIXES: new Map([[11, { dropNote: "both", setType: "Reading" }], [12, { dropNote: "public" }]]),
  SHOW_GUESTS: new Map([[4, [{ name: "Test Guest Player", certainty: "POSSIBLE" as const }, { name: "Test Author", certainty: "PROBABLE" as const }]]]),
  SEGMENT_FIXES: new Map([[13, { playedCertainty: "PROBABLE", workCertainty: "CONFIRMED" }], [9, { delivery: "PLAYED" }], [11, { noteIsPortion: true }],
    // HSA-205: a fix for a performance the old data does not have; the report lists it.
    [999, { delivery: "PLAYED" }],
    // HSA-328: one fix for each rule.
    [15, { dropNote: "both" }],
    [16, { notePublic: true }],
    [17, { privateNote: "Curator remark." }],
    [18, { extent: "FRAGMENT" }],
    [19, { work: { song: 2 } }],
    [20, { work: { work: "air" } }],
    // HSA-330: a segment of a dropped song, re-pointed to another work (performance 29 is not).
    [28, { work: { song: 2 } }],
    [21, { playedCitation: { source: "gdsets", note: "Reported by a taper." } }],
    [22, { dropNote: "public" }],
    [23, { dropNote: "public", noteIsPortion: true }],
    // Its song is not migrated and the fix names no work: no segment is made, so the report lists it.
    [24, { delivery: "PLAYED" }]]),
  // HSA-328: every credit of song 1 cites the Whitegum source, with a page.
  CREDIT_CITATIONS: new Map([[1, { source: "whitegum", place: "Page 3", note: "Credit as printed." }]]),
  // Review list 03: row 4 splits into a tease and three turns, row 5 is a summary, row 6 has
  // another speaker, a missing start, a note and an allusion; row 7 is an account split into three.
  STAGE_TALK: new Map([
    [4, { pieces: [{ song: 5 }, { words: "Play the test!", speaker: "audience" }, { words: "Peggy!", given: true, speaker: "audience" }, { words: "Sure, here is the test song." }] }],
    [5, { summary: true }],
    [6, { pieces: [{ words: "A test remark.", speaker: { musician: 2, certainty: "POSSIBLE" }, cutAtStart: true, publicNote: "see the test page", alludesTo: 1 }] }],
    // Row 7: an account of three pieces: another's poem recited, a song sung, a quote.
    [7, { pieces: [
      { summary: "A guest recites a stanza of [Test Ode](https://example.org/ode)", speaker: { musician: 2, certainty: "CONFIRMED" }, work: "ode", extent: "PARTIAL" },
      { summary: 'and Hunter sings a line of "Test Air."', work: "air", sung: true },
      { summary: "Hunter then quotes the test proverb.", quotes: "proverb" },
    ] }],
  ]),
  OUTSIDE_WORKS: new Map([
    ["ode", { title: "Test Ode", kind: "poem", author: "Test Poet" }],
    ["air", { title: "Test Air", kind: "song", traditional: true }],
    ["proverb", { title: "Test Proverb", kind: "poem", author: "Test Poet" }],
    // HSA-330: a work with two writers.
    ["duet", { title: "Test Duet", kind: "poem", authors: ["Test Poet", "Second Poet"] }],
  ]),
  // HSA-330: one entry for each new rule. Performance 25 gets three references; 8 has an old lead
  // vocal (musician 4) that the first entry repeats; 26 gets two new vocals; performance 27 has an
  // old entry for musician 5 (guitar) and none for musician 4. Song 1 has the old singer musician 4; song 24 is dropped.
  // Entries whose only item is skipped (a target, musician or instrument not migrated): performances 9 and 28 exist.
  SEGMENT_REFERENCES: new Map([[9, [{ kind: "quotes" as const, song: 24 }]], [25, [{ kind: "quotes" as const, song: 1 }, { kind: "alludes to" as const, work: "ode" }, { kind: "alludes to" as const, suite: "Eagle Mall" }, { kind: "quotes" as const, song: 1 }]]]),
  WORK_SINGERS: new Map([[1, ["Test Bassist", "Test Singer"]]]),
  SEGMENT_VOCALS: new Map([
    [8, [{ musician: 4, role: "LEAD" as const }, { musician: 2, role: "HARMONY" as const }]],
    [26, [{ musician: 2, role: "LEAD" as const }, { musician: 4, role: "BACKING" as const }]],
    [28, [{ musician: 999, role: "LEAD" as const }]],
  ]),
  SEGMENT_LINEUP: new Map([
    [27, [{ musician: 4, instruments: [1, 2] }, { musician: 5, instruments: [2] }]],
    [28, [{ musician: 999, instruments: [1] }]],
  ]),
  WORK_OTHER_NAMES: new Map([[2, ["Beta Alt", "Beta Extra"]]]),
  WORK_NOTES: new Map([[3, { body: "A note from the review.", isPublic: true }]]),
  DROPPED_SONGS: new Map([[24, "Not a song."]]),
  // Review list 09: Eagle Mall's parts in order. Song 7 has no suite tag; "test-part" has no old song.
  NEW_WORKS: new Map([["test-part", { title: "Test Part", words: ["Hunter"], music: ["Test Composer"] }]]),
  // Amagamalin Street is also an album: song 5 is its track 1 already, the title song is added.
  SUITE_PARTS: new Map([["Eagle Mall", [7, "test-part", 6]], ["Amagamalin Street", [5, 15]]]),
});
