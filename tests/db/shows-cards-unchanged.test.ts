// First: it mocks the Next-only imports with the plain server's stand-ins.
import { plainShowsHtml } from "../support/plain-shows-html";
import { createHash } from "node:crypto";
import { JSDOM } from "jsdom";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listEveryShowCard } from "@/lib/data/public/show-list";
import { getPrisma } from "@/lib/db";
import { seedRealisticArchive } from "../support/realistic-seed";
import { resetDatabase } from "../support/reset-database";

// The lighter card builder and markup (HSA-630) change how `/shows` is built, not what it says.
// On the generated archive, this draws the plain server's `/shows` and reduces its cards to what a
// reader gets: the text on screen, the text a screen reader hears, and every link (its address and
// its accessible name). The fingerprints were first taken from the cards before HSA-630,
// again when a partial song got a † in place of a note (HSA-638), and again when "(not certain)"
// became the "?" mark and " · Late show" became "(Late)" (2026-12-22), and again when the place line
// became one link, a date with no day lost its mark and a date's mark got the words "Possible
// date" (2026-12-23), and again when the card became the show list's row, whose band comes before
// its place (HSA-671, 2026-12-30). When a card's
// words or links change on purpose, or the generated archive changes, take them again: the test
// prints the new ones when it fails.

/** The cards' content as last agreed (2026-12-30): a SHA-256 of each list, and the list's length. */
const BEFORE = {
  cards: 755,
  seen: { length: 755, sha256: "9ae75d06231d5cd12d4a17d2706af621543e728dc1dd5b1da755fda89340598b" },
  heard: { length: 755, sha256: "23c8fe654ca445b674b1a364898667b9bafb3b2bede0022ee8068a71a0c02efc" },
  links: { length: 9967, sha256: "050d1ff16fe05d3cd076f102dd184cdb902d39d8bc1980f030f38c8cb28bef6f" },
};

const words = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();

/** The text of a node without the parts that `selector` matches. */
function textWithout(node: Element, selector: string): string {
  const copy = node.cloneNode(true) as Element;
  for (const part of copy.querySelectorAll(selector)) part.remove();
  return words(copy.textContent);
}

const fingerprint = (lines: string[]) => ({ length: lines.length, sha256: createHash("sha256").update(lines.join("\n")).digest("hex") });

describe("the /shows cards say the same after HSA-630", () => {
  const db = getPrisma();

  beforeAll(async () => {
    await resetDatabase(db);
    await seedRealisticArchive();
  }, 180_000);

  afterAll(() => resetDatabase(db));

  it("keeps the text on screen, the text a screen reader hears, and every link with its name", async () => {
    const list = await listEveryShowCard(db);
    const html = await plainShowsHtml(list);
    const cards = [...new JSDOM(html.toString()).window.document.querySelectorAll("[data-show-card]")];
    const now = {
      cards: cards.length,
      // One line per card: what is on screen, and what a screen reader hears.
      seen: fingerprint(cards.map((card) => textWithout(card, ".sr-only"))),
      heard: fingerprint(cards.map((card) => textWithout(card, '[aria-hidden="true"]'))),
      // One line per link: its address and its accessible name, in page order.
      links: fingerprint(cards.flatMap((card) => [...card.querySelectorAll("a")].map((link) => `${link.getAttribute("href")} ${textWithout(link, '[aria-hidden="true"]')}`))),
    };
    expect(now, `The cards changed. If that is meant, the new fingerprints are: ${JSON.stringify(now)}`).toEqual(BEFORE);
  }, 120_000);
});
