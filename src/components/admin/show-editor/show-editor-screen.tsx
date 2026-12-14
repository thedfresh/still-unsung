import { render, screen } from "@testing-library/react";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { ShowEditor } from "./show-editor";

/**
 * The show editor on the screen of a component test, and what the tests read of it. Import
 * `@/components/admin/editor-edge-mocks` first in the test file.
 */
export const openShow = (show: ShowEditData) => render(<ShowEditor show={show} recent={[]} kept={null} stored={<p>Stored facts</p>} />);

/** A setlist row, by its name ("Song, row 1, set 1"). */
export const rowOf = (name: string) => screen.getByRole("article", { name });

/** The save bar's count of unsaved changes, in words. */
export const countLine = () => (document.querySelector("#record-panel [role='region'] p.whitespace-nowrap")?.textContent ?? "").replace(/\s+/g, " ").trim();
