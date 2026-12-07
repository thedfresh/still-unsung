import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { Combobox } from "./combobox";

// HSA-408: inside a modal dialog, Escape that closes the list must not also cancel the dialog.
// A browser cancels the dialog on the key's default action, so the box cancels that default.

function Box({ text }: { text: string }) {
  return <Combobox id="pick" value={text} onValueChange={() => {}} options={[{ key: "1", label: "Invented Match" }]} onSelect={() => {}} listLabel="Matches" inputClassName="" />;
}

describe("Combobox Escape", () => {
  afterEach(cleanup);

  it("takes the key while the list is open", () => {
    render(<Box text="inv" />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    expect(screen.getByRole("listbox")).toBeTruthy();
    // fireEvent returns false when the default was prevented.
    expect(fireEvent.keyDown(input, { key: "Escape" })).toBe(false);
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("leaves the key to the dialog while the list is closed", () => {
    render(<Box text="inv" />);
    const input = screen.getByRole("combobox");
    fireEvent.focus(input);
    fireEvent.keyDown(input, { key: "Escape" });
    expect(fireEvent.keyDown(input, { key: "Escape" })).toBe(true);
  });
});
