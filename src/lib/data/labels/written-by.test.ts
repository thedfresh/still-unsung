import { describe, expect, it } from "vitest";
import { TRADITIONAL, writerLabels, writtenBy, writtenByText, type WriterCredit } from "@/lib/data/labels/written-by";

// The song list's "Written by" column (user, 2026-12-30): last names, words first. Invented people only.

const credit = (name: string, role: string, key: string, more: Partial<WriterCredit> = {}): WriterCredit => ({ role, kind: "ATTRIBUTED", name, lastName: null, key, certainty: "CONFIRMED", ...more });
const hunter = (role = "words") => credit("Robert Hunter", role, "robert-hunter", { lastName: "Hunter" });

/** The column's text for one work, with the labels of a list that holds only these works. */
function column(work: { traditional?: boolean; credits: WriterCredit[] }, ...others: { credits: WriterCredit[] }[]): string {
  const one = { traditional: work.traditional ?? false, credits: work.credits };
  return writtenByText(one, writtenBy(one, writerLabels([one, ...others])));
}

describe("writtenBy", () => {
  it("gives Hunter alone as his last name", () => {
    expect(column({ credits: [hunter()] })).toBe("Hunter");
  });

  it("gives two writers words first, whatever the order of the credits", () => {
    expect(column({ credits: [credit("Gus Smith", "music", "gus-smith"), hunter()] })).toBe("Hunter/Smith");
    expect(column({ credits: [hunter(), credit("Gus Smith", "music", "gus-smith")] })).toBe("Hunter/Smith");
  });

  it("gives one person for words and music once", () => {
    expect(column({ credits: [hunter("words"), hunter("music")] })).toBe("Hunter");
  });

  it("gives Traditional for a traditional work, and nothing for a work with no writing credit", () => {
    expect(column({ traditional: true, credits: [] })).toBe(TRADITIONAL);
    expect(column({ credits: [] })).toBe("");
    expect(column({ credits: [credit("Ada Bloom", "arrangement", "ada-bloom")] })).toBe("");
  });

  it("marks a doubtful attributed credit, and never a printed one", () => {
    const work = { traditional: false, credits: [hunter(), credit("Gus Smith", "music", "gus-smith", { certainty: "POSSIBLE" })] };
    expect(writtenBy(work, writerLabels([work])).map((one) => one.doubt)).toEqual([null, "possible"]);
    const printed = { traditional: false, credits: [credit("Gus Smith", "music", "gus-smith", { kind: "AS_CREDITED", certainty: "POSSIBLE" })] };
    expect(writtenBy(printed, writerLabels([printed]))[0].doubt).toBeNull();
  });

  it("reads the attributed credits, or the printed ones when none is attributed", () => {
    expect(column({ credits: [hunter(), credit("Cy Dunn", "music", "cy-dunn", { kind: "AS_CREDITED" })] })).toBe("Hunter");
    expect(column({ credits: [credit("Cy Dunn", "music", "cy-dunn", { kind: "AS_CREDITED" })] })).toBe("Dunn");
  });

  it("uses the stored last name, else the last word of the name", () => {
    expect(column({ credits: [credit("Ana de la Cruz", "words", "ana", { lastName: "de la Cruz" })] })).toBe("de la Cruz");
    expect(column({ credits: [credit("Ana Cruz", "words", "ana-cruz")] })).toBe("Cruz");
  });
});

describe("writerLabels", () => {
  it("tells two writers with the same last name apart by the whole name, across the list", () => {
    const one = { credits: [hunter(), credit("Gus Smith", "music", "gus-smith")] };
    const two = { credits: [hunter(), credit("Ivy Smith", "music", "ivy-smith")] };
    expect(column(one, two)).toBe("Hunter/Gus Smith");
    expect(column(two, one)).toBe("Hunter/Ivy Smith");
    expect(column(one)).toBe("Hunter/Smith");
  });
});
