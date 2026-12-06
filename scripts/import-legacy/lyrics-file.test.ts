import { describe, expect, it } from "vitest";
import { lyricsFileProblems, lyricsLookupProblems, parseLyricsFile, type LyricsLookup } from "./lyrics-file";

// HSA-396: the lyrics file's validator and its failure rules. Invented songs and words only.

/** The file as JSON gives it, before the check. */
interface RawFile {
  sources: Array<{ key: string; title: string; year: number; zoteroKey?: string }>;
  works: Array<{
    work: Record<string, unknown>;
    passages: Array<{ label: string; role: string; note?: string }>;
    versions: Array<{ name: string; source: string; page?: string; default: boolean; reviewed: boolean; places: Array<{ passage: string; wording: string | null; note?: string }> }>;
    note?: string;
  }>;
}

/** A good file: one old work matched, one new work, a repeated place, notes. */
function goodFile(): RawFile {
  return {
    sources: [{ key: "test-book", title: "Test Book", year: 1990, zoteroKey: "ZTEST1" }],
    works: [
      {
        work: { legacyId: "songs:1" },
        passages: [
          { label: "verse 1", role: "VERSE" },
          { label: "chorus", role: "CHORUS", note: "A passage note." },
        ],
        versions: [
          {
            name: "book words",
            source: "test-book",
            page: " p. 3 ",
            default: true,
            reviewed: true,
            places: [
              { passage: "verse 1", wording: "an invented line" },
              { passage: "chorus", wording: "an invented chorus" },
              { passage: "Chorus", wording: null, note: "A place note." },
            ],
          },
        ],
        note: "A work note.",
      },
      {
        work: { new: { title: "Invented Song", credits: [{ person: "Test Author", role: "words" }] } },
        passages: [{ label: "verse 1", role: "VERSE" }],
        versions: [{ name: "book words", source: "test-book", default: false, reviewed: false, places: [{ passage: "verse 1", wording: "another line" }] }],
      },
    ],
  };
}

describe("the lyrics file's validator", () => {
  it("accepts a good file and trims the text the save trims, never a wording", () => {
    expect(lyricsFileProblems(goodFile())).toEqual([]);
    const file = parseLyricsFile(goodFile());
    expect(file.works[0].versions[0].page).toBe("p. 3");
    expect(file.works[0].versions[0].places[2]).toEqual({ passage: "Chorus", wording: null, note: "A place note." });
    expect(file.works[1].work).toEqual({ new: { title: "Invented Song", credits: [{ person: "Test Author", role: "words" }] } });
  });

  it("refuses a file that is not an object with lists", () => {
    expect(lyricsFileProblems([])).toEqual(['The file must hold one JSON object with "sources" and "works".']);
    expect(lyricsFileProblems({})).toEqual(["file.sources must be a list.", "file.works must be a list."]);
  });

  it("refuses a bad source: key, title, year, a key used twice", () => {
    const file = goodFile();
    file.sources.push({ key: "Test Book", title: "", year: 0, zoteroKey: "ZTEST1" }, { key: "test-book", title: "Again", year: 1991, zoteroKey: "ZTEST2" });
    expect(lyricsFileProblems(file)).toEqual([
      'sources[1].key "Test Book" must be lower-case letters and digits, joined by single hyphens.',
      "sources[1].title must be a text that is not empty.",
      "sources[1].year must be a whole number from 1 to 9999.",
      'sources[1].zoteroKey "ZTEST1" is used by another source.',
      'sources[2].key "test-book" is used by another source.',
    ]);
  });

  it("refuses a work that is both old and new, a bad role, and two passages with one label", () => {
    const file = goodFile();
    file.works[0].work = { legacyId: "songs:1", new: { title: "X", credits: [] } };
    file.works[0].passages = [{ label: "verse 1", role: "VERSE" }, { label: " Verse 1 ", role: "SOLO" }];
    expect(lyricsFileProblems(file)).toEqual([
      'works[0].work must be { "legacyId": … } or { "new": … }, not both.',
      'works[0].passages[1].label "Verse 1" is the label of another passage of this work.',
      "works[0].passages[1].role must be one of VERSE, CHORUS, REFRAIN, BRIDGE, OTHER.",
      'works[0].versions[0].places[1].passage "chorus" names no passage of this work.',
      'works[0].versions[0].places[2].passage "Chorus" names no passage of this work.',
    ]);
  });

  it("refuses a place that names an unknown passage, without quoting a wording", () => {
    const file = goodFile();
    file.works[1].versions[0].places.push({ passage: "bridge", wording: "a secret invented line" });
    const problems = lyricsFileProblems(file);
    expect(problems).toEqual(['works[1].versions[0].places[1].passage "bridge" names no passage of this work.']);
    expect(problems.join(" ")).not.toContain("secret");
  });

  it("refuses an empty wording, an unknown source and flags that are not true or false", () => {
    const file = goodFile();
    file.works[1].versions[0] = { name: "x", source: "no-book", default: "yes", places: [{ passage: "verse 1", wording: " " }] } as unknown as RawFile["works"][number]["versions"][number];
    expect(lyricsFileProblems(file)).toEqual([
      'works[1].versions[0].source "no-book" is not a key of "sources".',
      "works[1].versions[0].default must be true or false.",
      "works[1].versions[0].reviewed must be true or false.",
      "works[1].versions[0].places[0].wording must be a text that is not empty, or null when the place repeats the passage's words.",
    ]);
  });

  it("refuses a work with two default versions", () => {
    const file = goodFile();
    file.works[0].versions.push({ ...file.works[0].versions[0], name: "second words" });
    expect(lyricsFileProblems(file)).toEqual(["works[0] has 2 default versions. Mark one only."]);
    expect(() => parseLyricsFile(file, "/tmp/test.json")).toThrow("IMPORT_LYRICS_FILE (/tmp/test.json) has mistakes:\n- works[0] has 2 default versions. Mark one only.");
  });
});

describe("the lyrics file against the archive", () => {
  const lookup: LyricsLookup = {
    work: (legacyId) => ({ "songs:1": 10, "songs:2": 11 })[legacyId],
    person: (name) => (name === "Test Author" ? 20 : undefined),
    creditRole: (name) => (name === "words" ? 30 : undefined),
    sourceTaken: (key) => key === "gdsets",
  };

  it("finds no problem in a file that matches", () => {
    expect(lyricsLookupProblems(parseLyricsFile(goodFile()), lookup)).toEqual([]);
  });

  it("stops on a legacy ID that matches no work, or the same work twice", () => {
    const file = goodFile();
    file.works[0].work = { legacyId: "songs:999" };
    file.works.push({ ...file.works[1], work: { legacyId: "songs:2" } }, { ...file.works[1], work: { legacyId: "songs:2" } });
    expect(lyricsLookupProblems(parseLyricsFile(file), lookup)).toEqual([
      'works[0].work.legacyId "songs:999" matches no work.',
      'works[3].work.legacyId "songs:2" names the same work as works[2].',
    ]);
  });

  it("stops on a person name that several people hold", () => {
    const file = goodFile();
    file.works[1].work = { new: { title: "Invented Song", credits: [{ person: "Twin Name", role: "words" }] } };
    const twin: LyricsLookup = { ...lookup, person: (name) => (name === "Twin Name" ? "ambiguous" : lookup.person(name)) };
    expect(lyricsLookupProblems(parseLyricsFile(file), twin)).toEqual(['works[1].work.new.credits[0].person "Twin Name" names several people.']);
  });

  it("stops on an unknown person or credit role", () => {
    const file = goodFile();
    file.works[1].work = { new: { title: "Invented Song", credits: [{ person: "Nobody Known", role: "words" }, { person: "Test Author", role: "kazoo" }] } };
    expect(lyricsLookupProblems(parseLyricsFile(file), lookup)).toEqual([
      'works[1].work.new.credits[0].person "Nobody Known" is not a person the archive has.',
      'works[1].work.new.credits[1].role "kazoo" is not a credit role.',
    ]);
  });

  it("stops on a source key the archive already has", () => {
    const file = goodFile();
    file.sources[0].key = "gdsets";
    file.works.forEach((work) => work.versions.forEach((version) => (version.source = "gdsets")));
    expect(lyricsLookupProblems(parseLyricsFile(file), lookup)).toEqual(["sources[0]: the key or Zotero key is already used by a source of the archive."]);
  });
});
