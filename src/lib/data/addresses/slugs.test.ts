import { describe, expect, it } from "vitest";
import { baseSlug, followsSlugRule, keyFor, keyMadeBySave, slugFor, slugMayBeTyped, slugProblem, slugify, type ShowSlugFacts, type ShowTie } from "./slugs";

const show = (facts: Partial<ShowSlugFacts>): ShowSlugFacts => ({
  kind: "Show",
  dateYear: 1980,
  dateMonth: 2,
  dateDay: 28,
  timeLabel: null,
  band: null,
  ...facts,
});

/** A taken-check over a fixed list of slugs that other records hold. */
const takenBy = (...slugs: string[]) => (slug: string) => slugs.includes(slug);

describe("a show's slug", () => {
  it("is the date, with the label when there is one", () => {
    expect(baseSlug(show({}))).toBe("1980-02-28");
    expect(baseSlug(show({ timeLabel: "Late" }))).toBe("1980-02-28-late");
  });

  it("writes an unknown date part as xx", () => {
    expect(baseSlug(show({ dateMonth: 7, dateDay: null, dateYear: 1961 }))).toBe("1961-07-xx");
    expect(baseSlug(show({ dateYear: null, dateMonth: null, dateDay: null }))).toBe("xxxx-xx-xx");
  });

  it("adds the band when the date and label are taken", async () => {
    const facts = show({ timeLabel: "Late", band: "jgb" });
    expect(await slugFor(facts, takenBy("1980-02-28-late"))).toBe("1980-02-28-late-jgb");
  });

  const tie = (facts: Partial<ShowTie>): ShowTie => ({ band: null, city: null, venue: null, ...facts });
  const ithaca = { slug: "ithaca", region: "ny" };
  const berkeley = { slug: "berkeley", region: "ca" };

  it("rule 1: a Robert Hunter show never takes a band suffix, and holds the plain slug whatever the order", async () => {
    const hunter = show({ timeLabel: "Late", band: "robert-hunter" });
    // Tied with another band's show, Hunter does not add his band; the other show adds its band.
    expect(await slugFor(hunter, takenBy("1980-02-28-late"), () => tie({ band: "jerry-garcia-band" }))).toBe("1980-02-28-late-2");
    const other = show({ timeLabel: "Late", band: "jerry-garcia-band" });
    expect(await slugFor(other, takenBy("1980-02-28-late"), () => tie({ band: "robert-hunter" }))).toBe("1980-02-28-late-jerry-garcia-band");
  });

  it("rule 2: shows still tied add the city and state where the cities differ", async () => {
    const facts = show({ band: "invented-band", city: berkeley, venue: "a-hall" });
    const holder = () => tie({ band: "invented-band", city: ithaca, venue: "a-barn" });
    expect(await slugFor(facts, takenBy("1980-02-28"), holder)).toBe("1980-02-28-berkeley-ca");
  });

  it("rule 3: else the venue's slug", async () => {
    const facts = show({ band: "invented-band", city: ithaca, venue: "wbru-fm-studio" });
    const holder = () => tie({ band: "invented-band", city: ithaca, venue: "a-barn" });
    expect(await slugFor(facts, takenBy("1980-02-28"), holder)).toBe("1980-02-28-wbru-fm-studio");
  });

  it("rule 4: only shows at the same venue still tied add -2, then -3", async () => {
    const facts = show({ band: "invented-band", city: ithaca, venue: "a-barn" });
    const holder = () => tie({ band: "invented-band", city: ithaca, venue: "a-barn" });
    expect(await slugFor(facts, takenBy("1980-02-28"), holder)).toBe("1980-02-28-2");
    expect(await slugFor(facts, takenBy("1980-02-28", "1980-02-28-2"), holder)).toBe("1980-02-28-3");
  });

  it("takes nothing else: no event kind, no old ending", () => {
    // The old forms `-interview`, `-spurious`, `-1` and `-unknown` came from outside the rule.
    expect(baseSlug(show({ dateYear: 1979, dateMonth: 5, dateDay: 9 }))).toBe("1979-05-09");
  });
});

describe("any other record's slug", () => {
  it("follows its name, with -2 for a tie", async () => {
    expect(await slugFor({ kind: "Work", name: "Sugaree" }, takenBy())).toBe("sugaree");
    expect(await slugFor({ kind: "Person", name: "Jane Roe" }, takenBy("jane-roe"))).toBe("jane-roe-2");
  });
});

describe("punctuation (item 175)", () => {
  it("is removed, not turned into a dash", () => {
    expect(slugify("Idiot's Delight")).toBe("idiots-delight");
    expect(slugify("A Red Dog's Decoration Day")).toBe("a-red-dogs-decoration-day");
    expect(slugify("Jaaz #3")).toBe("jaaz-3");
    expect(slugify("Reuben And Cérise")).toBe("reuben-and-cerise");
    expect(slugify("Dark-Star (Reprise)")).toBe("dark-star-reprise");
  });

  it("turns a slash, an en dash or an em dash between words into a dash", () => {
    expect(slugify("Hunter/Melton Band")).toBe("hunter-melton-band");
    expect(slugify("Ivory Wheels/Rosewood Track")).toBe("ivory-wheels-rosewood-track");
    expect(slugify("University of Missouri–Kansas City")).toBe("university-of-missouri-kansas-city");
    expect(slugify("Left—Right")).toBe("left-right");
  });
});

describe("a work that shares its title (item 175)", () => {
  it("takes its kind as a suffix, and a name with no shared title does not", () => {
    expect(baseSlug({ kind: "Work", name: "Idiot's Delight", sharedKind: "Song" })).toBe("idiots-delight-song");
    expect(baseSlug({ kind: "Work", name: "Idiot's Delight", sharedKind: null })).toBe("idiots-delight");
  });
});

describe("a typed slug (item 175)", () => {
  it("has lowercase letters, digits and single dashes", () => {
    for (const good of ["idiots-delight", "jaaz-3", "a"]) expect(slugProblem(good)).toBeNull();
    for (const bad of ["", "Idiots-Delight", "idiots--delight", "-idiots", "idiots-", "idiot's", "idiots delight", "idiots_delight"]) expect(slugProblem(bad)).not.toBeNull();
  });

  it("may be typed for a work, person, place, band and source, never a show", () => {
    for (const type of ["Work", "Person", "Place", "Band", "Source"]) expect(slugMayBeTyped(type)).toBe(true);
    expect(slugMayBeTyped("Show")).toBe(false);
  });
});

describe("the key of a new person (item 152)", () => {
  const taken = (...keys: string[]) => (key: string) => keys.includes(key);

  it("follows the name as a slug", async () => {
    expect(await keyFor("Gus Smith", taken())).toBe("gus-smith");
    expect(await keyFor("  Zoë  O'Neil ", taken())).toBe("zoe-oneil");
  });

  it("adds the first free number to a taken key", async () => {
    expect(await keyFor("Gus Smith", taken("gus-smith"))).toBe("gus-smith-2");
    expect(await keyFor("Gus Smith", taken("gus-smith", "gus-smith-2"))).toBe("gus-smith-3");
  });

  it("is made by the save for a person and a source only, so their create may leave the key out (HSA-401)", () => {
    expect([keyMadeBySave("Person", "key"), keyMadeBySave("Source", "key")]).toEqual([true, true]);
    expect([keyMadeBySave("Band", "key"), keyMadeBySave("Source", "title"), keyMadeBySave("toString", "key")]).toEqual([false, false, false]);
  });
});

describe("followsSlugRule", () => {
  it("covers the record types with a page, except guide pages", () => {
    for (const type of ["Show", "Work", "Place", "Band", "Person", "Source"]) expect(followsSlugRule(type)).toBe(true);
    expect(followsSlugRule("GuidePage")).toBe(false);
    expect(followsSlugRule("Segment")).toBe(false);
  });
});
