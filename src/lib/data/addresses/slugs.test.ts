import { describe, expect, it } from "vitest";
import { baseSlug, followsSlugRule, planTies, slugFor, slugify, type ShowSlugFacts, type ShowTie } from "./slugs";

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

describe("slugify", () => {
  it("drops accents, case and punctuation", () => {
    expect(slugify("Reuben And Cérise")).toBe("reuben-and-cerise");
    expect(slugify("  Sugaree!  ")).toBe("sugaree");
    expect(slugify("Bill Gallagher")).toBe("bill-gallagher");
  });
});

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

  it("adds -2 when the band is taken too, and -3 after that", async () => {
    const facts = show({ timeLabel: "Late", band: "jgb" });
    expect(await slugFor(facts, takenBy("1980-02-28-late", "1980-02-28-late-jgb"))).toBe("1980-02-28-late-jgb-2");
    expect(await slugFor(facts, takenBy("1980-02-28-late", "1980-02-28-late-jgb", "1980-02-28-late-jgb-2"))).toBe("1980-02-28-late-jgb-3");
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

  it("rule 1 in the import: the Hunter show takes the bare slug whatever the order, the other band adds its slug", () => {
    const hunter = show({ dateDay: null, band: "robert-hunter" });
    const trio = show({ dateDay: null, band: "garcia-leicester-hunter" });
    const plan = planTies("1980-02-xx", [{ id: 1, facts: trio }, { id: 2, facts: hunter }]);
    expect(plan.get(2)).toBe("1980-02-xx");
    expect(plan.get(1)).toBe("1980-02-xx-garcia-leicester-hunter");
  });

  it("rule 2 in the import: when a tie is split by city, every tied show takes its suffix", () => {
    const ithacaShow = { id: 1, facts: show({ band: "b", city: ithaca, venue: "a-barn" }) };
    const berkeleyShow = { id: 2, facts: show({ band: "b", city: berkeley, venue: "a-hall" }) };
    const plan = planTies("1980-02-28", [ithacaShow, berkeleyShow]);
    expect(plan.get(1)).toBe("1980-02-28-ithaca-ny");
    expect(plan.get(2)).toBe("1980-02-28-berkeley-ca");
  });

  it("rule 3 in the import: when a tie is split by venue, every tied show takes its venue name", () => {
    const plan = planTies("1980-02-28", [
      { id: 1, facts: show({ band: "b", city: ithaca, venue: "wbru-fm-studio" }) },
      { id: 2, facts: show({ band: "b", city: ithaca, venue: "a-barn" }) },
      { id: 3, facts: show({ band: "b", city: ithaca, venue: "a-barn" }) },
    ]);
    expect([plan.get(1), plan.get(2), plan.get(3)]).toEqual(["1980-02-28-wbru-fm-studio", "1980-02-28-a-barn", "1980-02-28-a-barn-2"]);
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

  it("adds -2 straight away for a show with no band", async () => {
    expect(await slugFor(show({}), takenBy("1980-02-28"))).toBe("1980-02-28-2");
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

  it("is none for a record with no name yet, and `untitled` for a name with no letters", async () => {
    expect(await slugFor({ kind: "Place", name: null }, takenBy())).toBeNull();
    expect(baseSlug({ kind: "Work", name: "???" })).toBe("untitled");
  });
});

describe("followsSlugRule", () => {
  it("covers the record types with a page, except guide pages", () => {
    for (const type of ["Show", "Work", "Place", "Band", "Person", "Source"]) expect(followsSlugRule(type)).toBe(true);
    expect(followsSlugRule("GuidePage")).toBe(false);
    expect(followsSlugRule("Segment")).toBe(false);
  });
});
