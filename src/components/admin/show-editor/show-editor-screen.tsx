import { render, screen } from "@testing-library/react";
import { afterEach, beforeAll, beforeEach } from "vitest";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { ShowEditor } from "./show-editor";

/**
 * The show editor on the screen of a component test, and what the tests read of it. Import
 * `@/components/admin/editor-edge-mocks` first in the test file.
 */
export const openShow = (show: ShowEditData) => render(<ShowEditor show={show} recent={[]} kept={null} stored={<p>Stored facts</p>} />);

/** A setlist row, by its name ("Song, row 1, set 1"). */
export const rowOf = (name: string) => screen.getByRole("article", { name });

/** The places of every invented words version of the segment panel's tests: verse 1, the chorus and verse 2. */
export const PLACES = { VERSE_1: { id: 7, label: "Verse 1" }, CHORUS: { id: 8, label: "Chorus" }, VERSE_2: { id: 9, label: "Verse 2" } };

/**
 * The segment panel in a component test (HSA-534, HSA-535): jsdom does not scroll, and each words
 * version the panel reads sings `PLACES` in order. Call it at the top of a describe block.
 */
export function panelReads(edge: { versionLyrics: { mockImplementation: (answer: () => Promise<unknown>) => unknown; mockReset: () => unknown } }) {
  beforeAll(() => {
    Element.prototype.scrollIntoView = () => {};
    Element.prototype.scrollTo = () => {};
  });
  beforeEach(() => {
    edge.versionLyrics.mockImplementation(async () => ({ ok: true, data: { variants: [], places: [PLACES.VERSE_1, PLACES.CHORUS, PLACES.VERSE_2] } }));
  });
  afterEach(() => {
    edge.versionLyrics.mockReset();
  });
}

/** The save bar's count of unsaved changes, in words. */
export const countLine = () => (document.querySelector("#record-panel [role='region'] p.whitespace-nowrap")?.textContent ?? "").replace(/\s+/g, " ").trim();
