import { describe, expect, it } from "vitest";
import { albumTitleOf, hasGuideBlocks, takesGuideBlocks, listenBlockText, parseDeeper, parseGuide, parseListen, DEEPER_BLOCK_TEXT } from "./blocks";

const LISTEN = "```listen\n[[1978-05-27 late]] invented.item\nWhy one.\nWhy two.\nAlso: [[1978-05-28]], next night.\n```";

describe("parseListen", () => {
  it("reads the show, the item, the reason and the more to hear", () => {
    const block = parseListen("[[1978-05-27 late]] invented.item\nWhy one.\n\nWhy two.\nAlso: [a tape](https://example.org) here.\nalso: another");
    expect(block.show?.target).toBe("1978-05-27 late");
    expect(block).toMatchObject({ item: "invented.item", why: "Why one.\n\nWhy two.", also: ["[a tape](https://example.org) here.", "another"] });
  });
  it("keeps the words of a block with no recording as the reason", () => {
    expect(parseListen("Only words here.")).toEqual({ show: null, item: null, why: "Only words here.", also: [] });
    expect(parseListen("[[1978-05-27]] was a night to hear")).toMatchObject({ show: null, item: null, why: "[[1978-05-27]] was a night to hear" });
  });
});

describe("parseDeeper", () => {
  it("reads each line by its first word and names the lines it cannot read", () => {
    expect(parseDeeper("Deadcast: [One](https://example.org) Words.\n- album: [[album:Live ’85]]\nNonsense\n\nOther: x\nWatch: y")).toEqual({
      lines: [
        { kind: "deadcast", text: "[One](https://example.org) Words." },
        { kind: "album", text: "[[album:Live ’85]]" },
        { kind: "watch", text: "y" },
      ],
      unread: ["Nonsense", "Other: x"],
    });
  });
  it("names an album with a straight apostrophe", () => {
    expect(albumTitleOf({ kind: "album", text: "[[album:Live ’85]]" })).toBe("Live '85");
    expect(albumTitleOf({ kind: "album", text: "Live '85" })).toBeNull();
  });
});

describe("parseGuide", () => {
  it("cuts the text into chapters, with each recording beside the paragraph above it", () => {
    const guide = parseGuide(`Opening.\n\n## First Years (1961-1975)\nOne.\n\nTwo.\n\n${LISTEN}\n\nThree.\n\n\`\`\`deeper\nRead: a\n\`\`\`\n## Later (1985-89)\nFour.\n## Later (1999-2004)\n${LISTEN}`);
    expect(guide.opening).toBe("Opening.");
    expect(guide.chapters.map((one) => [one.title, one.years, one.id])).toEqual([
      ["First Years", "1961–75", "first-years"],
      ["Later", "1985–89", "later"],
      ["Later", "1999–2004", "later-2"],
    ]);
    expect(guide.chapters[0].units.map((unit) => [unit.text, unit.listen.length])).toEqual([["One.", 0], ["Two.", 1], ["Three.", 0]]);
    expect(guide.chapters[0].deeper).toEqual([{ kind: "read", text: "a" }]);
    expect(guide.chapters[2].units).toMatchObject([{ text: "", listen: [{ item: "invented.item" }] }]);
  });
  it("puts two recordings in a row beside one paragraph, and never cuts a list", () => {
    const [chapter] = parseGuide(`## A\nIntro.\n\n- one\n\n- two\n\n${LISTEN}\n\n${LISTEN}`).chapters;
    expect(chapter.units).toHaveLength(1);
    expect(chapter.units[0].listen).toHaveLength(2);
  });
  it("reads Windows line ends, and leaves an open block as text", () => {
    expect(hasGuideBlocks(LISTEN.replace(/\n/g, "\r\n"))).toBe(true);
    expect(hasGuideBlocks("```listen\nno end")).toBe(false);
    expect(hasGuideBlocks("```\ncode\n```")).toBe(false);
  });
});

it("only a page under /guides/ takes blocks", () => {
  expect(["/guides/field-guide", "/about", "/", null].map(takesGuideBlocks)).toEqual([true, false, false, false]);
});

it("an unclosed block stays text, and never takes the prose or the block after it", () => {
  const [chapter] = parseGuide(`## A\nOne.\n\n\`\`\`deeper\nRead: a\n\nTwo.\n\n${LISTEN}\n\nThree.`).chapters;
  expect(chapter.deeper).toEqual([]);
  expect(chapter.units.map((unit) => unit.text).join("\n")).toMatch(/One\.[\s\S]*```deeper\nRead: a[\s\S]*Two\.[\s\S]*Three\./);
  expect(chapter.units.flatMap((unit) => unit.listen)).toMatchObject([{ item: "invented.item" }]);
});

it("the editor's new blocks read back", () => {
  expect(parseGuide(`## A\nText.${listenBlockText({ show: "1978-05-27 late", item: "invented.item" })}${DEEPER_BLOCK_TEXT}`).chapters[0]).toMatchObject({
    units: [{ text: "Text.", listen: [{ item: "invented.item", why: "Why listen." }] }],
    deeper: [{ kind: "deadcast" }, { kind: "album" }, { kind: "read" }],
  });
});

it("counts the blocks before the first chapter, which readers do not see", () => {
  const guide = parseGuide("```listen\n[[1961-05-02]] invented.item\nWhy.\n```\n\nThe opening.\n\n## One\nText.");
  expect(guide).toMatchObject({ opening: "The opening.", misplaced: 1 });
  expect(parseGuide("The opening.\n\n## One\nText.").misplaced).toBe(0);
});
