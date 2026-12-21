import { describe, expect, it } from "vitest";
import { hunterOut, set, song, vocal } from "@/lib/shows/test-objects";
import { buildShowSetlist } from "./setlist";
import { keyStylesOf } from "./setlist-key";

const styles = (...sets: Parameters<typeof buildShowSetlist>[0]) => keyStylesOf(buildShowSetlist(sets).sets);

describe("keyStylesOf (HSA-638)", () => {
  it("is empty for a setlist with no style, and for no setlist", () => {
    expect(styles(set([song(1, "Alpha"), song(2, "Beta")]))).toEqual([]);
    expect(styles()).toEqual([]);
  });

  it("lists the styles used in any set, each once, in the key's order", () => {
    expect(
      styles(
        set([song(1, "Alpha", { extent: "PARTIAL" }), song(2, "Beta", { cutAtEnd: true })]),
        set([song(3, "Gamma", { playedCertainty: "PROBABLE" }), song(4, "Delta", { vocals: [vocal("Jane Doe")] }), song(5, "Epsilon", { extent: "PARTIAL" })]),
      ),
    ).toEqual(["otherSinger", "fromMemory", "tapeCut", "partial"]);
  });

  it("leaves out the singer's colour when every such song is grey: Hunter sat it out", () => {
    expect(styles(set([song(1, "Alpha", { vocals: [vocal("Jane Doe")], lineup: [hunterOut()], hunterSatOut: true })]))).toEqual([]);
  });
});
