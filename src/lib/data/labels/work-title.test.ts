import { describe, expect, it } from "vitest";
import { sharedTitleSlugWords } from "@/lib/data/labels/work-title";

// Item 188 (HSA-499): the words a slug adds when works share a title. Invented people only.

const credit = (name: string, role = "words", isHunter = false, lastName: string | null = null) => ({ role, kind: "ATTRIBUTED" as const, name, lastName, isHunter });
const hunter = credit("Robert Hunter", "words", true);

describe("sharedTitleSlugWords", () => {
  it("adds nothing for Hunter's song, co-writes included, and the kind for his other kinds", () => {
    expect(sharedTitleSlugWords({ kind: "Song", traditional: false, credits: [hunter] })).toBeNull();
    expect(sharedTitleSlugWords({ kind: "Song", traditional: false, credits: [hunter, credit("Gus Smith", "music")] })).toBeNull();
    expect(sharedTitleSlugWords({ kind: "Suite", traditional: false, credits: [hunter] })).toBe("Suite");
  });

  it("adds the first writer's last name for a work by others, else the last word of the name", () => {
    expect(sharedTitleSlugWords({ kind: "Song", traditional: false, credits: [credit("Ada Bloom", "words", false, "Bloom"), credit("Cy Dunn")] })).toBe("Bloom");
    expect(sharedTitleSlugWords({ kind: "Song", traditional: false, credits: [credit("Ada Bloom"), credit("Cy Dunn")] })).toBe("Bloom");
  });

  it("adds traditional, and the kind for a work with no writer", () => {
    expect(sharedTitleSlugWords({ kind: "Song", traditional: true, credits: [] })).toBe("traditional");
    expect(sharedTitleSlugWords({ kind: "Poem", traditional: false, credits: [] })).toBe("Poem");
    expect(sharedTitleSlugWords({ kind: "Song", traditional: false, credits: [credit("Ada Bloom", "arrangement")] })).toBe("Song");
  });
});
