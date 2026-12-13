import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FlowPanel } from "@/components/admin/show-editor/cite";
import { EditorRail } from "@/components/admin/show-editor/editor-rail";
import { EntryMenu } from "@/components/admin/record-panel/entry-menu";
import { CloseButton } from "@/components/admin/ui/close-button";
import { sourceFiles } from "@/lib/test-source-files";

// HSA-505: every pop-up box of the admin has the one × in its top-right corner. The guard reads
// the source: a file that makes a dialog or a drawer uses `CloseButton`. The box-in-the-flow
// panels that are not dialogs are listed, and each is rendered below.

vi.mock("@/app/admin/picker-action", () => ({
  searchPickerAction: vi.fn(async () => ({ ok: true, data: [] })),
}));

afterEach(cleanup);

/** Panels that open beside or under a line and are not `role="dialog"`: each has the shared × too. */
const BOX_FILES = ["src/components/admin/show-editor/cite.tsx", "src/components/admin/record-panel/entry-menu.tsx"];

describe("the close button of a pop-up box", () => {
  it("is in every file that makes a dialog or a box", () => {
    const files = ["src/components/admin", "src/app/admin"].flatMap(sourceFiles);
    const dialogs = files.filter((file) => /role="dialog"|<dialog\b/.test(readFileSync(file, "utf8")));
    expect(dialogs.length).toBeGreaterThan(0);
    for (const file of [...dialogs, ...BOX_FILES]) {
      expect(readFileSync(file, "utf8"), `${file} must use the shared CloseButton`).toContain("<CloseButton");
    }
  });

  it("is in every drawer: a box a button opens by a shared id (`aria-controls={X_ID}`)", () => {
    const files = ["src/components/admin", "src/app/admin"].flatMap(sourceFiles);
    const texts = new Map(files.map((file) => [file, readFileSync(file, "utf8")]));
    // A drawer's id is a constant in capitals, exported by the file that draws the drawer. A menu or
    // a suggestion list takes a local id (`menuId`, `listId`), so it is not a drawer.
    const ids = new Set([...texts.values()].flatMap((text) => [...text.matchAll(/aria-controls=\{([A-Z][A-Z0-9_]*)\}/g)].map((m) => m[1])));
    const drawers = [...ids].map((id) => [...texts].find(([, text]) => new RegExp(`export const ${id}\\b`).test(text))?.[0] ?? id);
    expect(drawers).toEqual(expect.arrayContaining(["src/components/admin/show-editor/editor-rail.tsx", "src/components/admin/show-editor/proposal-drawer.tsx"]));
    for (const file of drawers) {
      expect(texts.get(file) ?? "", `${file} draws a drawer and must use the shared CloseButton`).toContain("<CloseButton");
    }
  });

  it("is in the show editor's rail while it is a drawer", () => {
    const onClose = vi.fn();
    render(<EditorRail tab="public" onTab={() => {}} history={null} legacy={null} publicHref={null} stored={null} onClose={onClose} />);
    fireEvent.click(screen.getByRole("button", { name: "Close: The old site, public page, history and stored facts" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("reads 'Close: <title>', is a 44 px target in the top-right corner, and calls onClose", () => {
    const onClose = vi.fn();
    render(<CloseButton title="Citations of the show" onClose={onClose} />);
    const button = screen.getByRole("button", { name: "Close: Citations of the show" });
    expect(button.className).toContain("size-11");
    expect(button.className).toContain("right-1 top-1");
    fireEvent.click(button);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("is in a flow panel, which closes with it and with Escape", () => {
    const onClose = vi.fn();
    render(
      <FlowPanel label="Cite ticked rows" onClose={onClose}>
        <p>Body</p>
      </FlowPanel>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Close: Cite ticked rows" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByLabelText("Cite ticked rows"), { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("is in the notes panel of an entry", () => {
    render(<EntryMenu name="bill row 1" panel={<p>Notes</p>} />);
    fireEvent.click(screen.getByRole("button", { name: /More for bill row 1/ }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Notes, mentions and changes" }));
    expect(screen.getByText("Notes")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Close: Notes, mentions and changes of bill row 1" }));
    expect(screen.queryByText("Notes")).toBeNull();
  });
});
