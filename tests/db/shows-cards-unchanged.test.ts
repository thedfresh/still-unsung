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
// became the "?" mark and " · Late show" became "(Late)" (2026-12-22). When a card's
// words or links change on purpose, or the generated archive changes, take them again: the test
// prints the new ones when it fails.

/** The cards' content as last agreed (2026-12-22): a SHA-256 of each list, and the list's length. */
const BEFORE = {
  cards: 755,
  seen: { length: 755, sha256: "8ac7a25ff7feeb75208d6fe4b3d82961f791101cd9c538e64ae6b9e879950ef7" },
  heard: { length: 755, sha256: "74efec94d77fa0b4764c59887d1de0bf8fd625eb809baed9b4034703d5175edc" },
  links: { length: 11312, sha256: "a003aded0949def4637c9b7c6f61cb2ae8071b5d0c5d1a6b25514d9546702e2b" },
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
