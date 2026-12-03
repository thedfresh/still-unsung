import { describe, expect, it } from "vitest";
import type { PublicDateParts, PublicShow } from "@/lib/data/public/show-types";
import { jsonLdText, showJsonLd } from "@/lib/json-ld";
import { set, show as baseShow, song, talk } from "@/lib/shows/test-objects";
import { publicDate, showNotice, showSummary } from "@/lib/data/wording";

const date = (over: Partial<PublicDateParts> = {}): PublicDateParts => ({
  dateYear: 1980,
  dateMonth: 11,
  dateDay: 14,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
  dateAsWritten: null,
  dateCertainty: "CONFIRMED",
  ...over,
});

const show = (over: Partial<PublicShow> = {}): PublicShow => baseShow({ date: date(), ...over });

describe("publicDate", () => {
  it("writes a full date in words with an ISO value", () => {
    expect(publicDate(date())).toEqual({ text: "November 14, 1980", iso: "1980-11-14" });
  });

  it("writes a partial date with only what is known", () => {
    expect(publicDate(date({ dateDay: null }))).toEqual({ text: "November 1980", iso: "1980-11" });
    expect(publicDate(date({ dateMonth: null, dateDay: null }))).toEqual({ text: "1980", iso: "1980" });
  });

  it("gives no ISO value for a date that is not confirmed, and says so in words", () => {
    expect(publicDate(date({ dateCertainty: "PROBABLE" }))).toEqual({ text: "November 14, 1980 (probable)", iso: null });
  });

  it("says when the date is not known", () => {
    expect(publicDate(date({ dateYear: null, dateMonth: null, dateDay: null }))).toEqual({ text: "Date not known", iso: null });
    expect(publicDate(date({ dateYear: null, dateMonth: null, dateDay: null, dateAsWritten: "summer '80" })).text).toBe("summer '80 (date as written)");
  });
});

describe("showSummary", () => {
  it("names the performer, the place and the date, and says it is the archive's record", () => {
    expect(showSummary(show())).toBe(
      "The archive records a show by Robert Hunter at Test Hall on November 14, 1980. The archive holds no setlist for it yet.",
    );
  });

  it("counts songs by the counting rules, names the fragments and counts recordings; talk is not a song", () => {
    const text = showSummary(
      show({
        sets: [set([song(1, "Song", { joinsNext: true }), song(2, "Other"), song(1, "Song"), talk("Hello"), song(3, "Heart Of Glass", { extent: "FRAGMENT", counting: "fragment" })])],
        recordings: [{ id: 1, type: null, taper: null, lengthMinutes: null, inCirculation: true, links: [] }],
      }),
    );
    expect(text).toBe(
      "The archive records a show by Robert Hunter at Test Hall on November 14, 1980: 2 songs and a fragment of Heart Of Glass. The archive lists 1 recording of it.",
    );
  });
});

describe("show JSON-LD", () => {
  it("omits the start date for an uncertain date and the location for an unknown place", () => {
    const ld = showJsonLd(show({ date: date({ dateCertainty: "POSSIBLE" }), placeName: null }));
    expect(ld).not.toHaveProperty("startDate");
    expect(ld).not.toHaveProperty("location");
  });

  it("gives a partial ISO date for a partial date", () => {
    expect(showJsonLd(show({ date: date({ dateDay: null }) }))).toMatchObject({ startDate: "1980-11" });
  });

  it("escapes < so a value cannot close the script tag", () => {
    expect(jsonLdText({ name: "</script><b>" })).not.toContain("<");
  });
});

describe("showNotice", () => {
  it("marks a canceled, a spurious and a Hunter-absent show, and no other", () => {
    expect(showNotice({ status: "CANCELED", hunterAbsent: false })).toBe("Canceled");
    expect(showNotice({ status: "SPURIOUS", hunterAbsent: false })).toMatch(/did not take place/);
    expect(showNotice({ status: "TOOK_PLACE", hunterAbsent: true })).toBe("Hunter did not perform at this show");
    expect(showNotice({ status: "TOOK_PLACE", hunterAbsent: false })).toBeNull();
  });
});
