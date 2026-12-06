import { describe, expect, it } from "vitest";
import { sungByText } from "@/lib/data/wording";
import { singersOfItem } from "./singers";
import { song, vocal } from "./test-objects";

describe("singersOfItem", () => {
  it("Hunter: no entry and no derived singer, or an entry that names him, keeps the title plain", () => {
    expect(singersOfItem(song(1, "A"))).toEqual({ people: [], byOther: false });
    const named = singersOfItem(song(1, "A", { vocals: [vocal("Robert Hunter", { isHunter: true })] }));
    expect(named.byOther).toBe(false);
  });

  it("another singer, from a lead entry of the whole row or from the work's default singer", () => {
    const entry = singersOfItem(song(1, "A", { vocals: [vocal("Jane Doe", { personSlug: "jane-doe" })] }));
    expect(entry).toEqual({ people: [{ name: "Jane Doe", personSlug: "jane-doe", isHunter: false }], byOther: true });
    const derived = singersOfItem(song(1, "A", { derivedSingers: [{ name: "Dee Fault", personSlug: null }] }));
    expect(derived).toEqual({ people: [{ name: "Dee Fault", personSlug: null, isHunter: false }], byOther: true });
  });

  it("two singers: both leads, in entry order; Hunter beside another singer still colours the title", () => {
    const two = singersOfItem(song(1, "A", { vocals: [vocal("Jane Doe"), vocal("John Roe")] }));
    expect(two.people.map((person) => person.name)).toEqual(["Jane Doe", "John Roe"]);
    expect(sungByText(two.people.map((person) => person.name))).toBe("sung by Jane Doe, John Roe");
    expect(singersOfItem(song(1, "A", { vocals: [vocal("Robert Hunter", { isHunter: true }), vocal("Jane Doe")] })).byOther).toBe(true);
  });

  it("an unknown singer colours the title and reads as a singer who is not named", () => {
    const unknown = singersOfItem(song(1, "A", { vocals: [vocal(null)] }));
    expect(unknown).toEqual({ people: [{ name: null, personSlug: null, isHunter: false }], byOther: true });
    expect(sungByText([null])).toBe("sung by a singer who is not named");
  });

  it("a harmony or a lead of one part never changes who sang the song", () => {
    const parts = song(1, "A", { vocals: [vocal("Harmony Singer", { role: "HARMONY", songLead: false }), vocal("Bridge Singer", { songLead: false, partWords: "lead on the bridge" })] });
    expect(singersOfItem(parts)).toEqual({ people: [], byOther: false });
  });
});
