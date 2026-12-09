import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

// HSA-406: the record picker of the admin editors. It replaces the browser tests of the picker.

function Picker({ onSelect, name }: { onSelect: (key: string) => void; name?: string }) {
  const [text, setText] = useState("");
  return (
    <form onSubmit={(event) => event.preventDefault()}>
      <Combobox
        id="pick"
        name={name}
        value={text}
        onValueChange={setText}
        options={[
          { key: "stored", label: "Invented Alpha" },
          { key: "new", label: `+ new band: ${text}` },
        ]}
        onSelect={(option) => onSelect(option.key)}
        listLabel="Matching band"
        inputClassName=""
      />
    </form>
  );
}

describe("Combobox as a record picker", () => {
  afterEach(cleanup);

  it("shows the matches as you type, with the new record last", () => {
    render(<Picker onSelect={() => {}} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Invented Alpha" } });
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual(["Invented Alpha", "+ new band: Invented Alpha"]);
  });

  it("picks with the arrow key and Enter", () => {
    const pick = vi.fn();
    render(<Picker onSelect={pick} />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Inv" } });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(input.getAttribute("aria-activedescendant")).toBeTruthy();
    fireEvent.keyDown(input, { key: "Enter" });
    expect(pick).toHaveBeenCalledWith("stored");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("picks with a click", () => {
    const pick = vi.fn();
    render(<Picker onSelect={pick} />);
    fireEvent.change(screen.getByRole("combobox"), { target: { value: "Inv" } });
    fireEvent.click(screen.getByRole("option", { name: /^\+ new band/ }));
    expect(pick).toHaveBeenCalledWith("new");
  });

  it("closes on Escape, and the typed name still offers the new record", () => {
    render(<Picker onSelect={() => {}} />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Hall" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    fireEvent.change(input, { target: { value: "Hall!" } });
    expect(screen.getByRole("option", { name: "+ new band: Hall!" })).toBeTruthy();
  });

  it("never submits the form around it on Enter with no match chosen; a named box still submits", () => {
    render(<Picker onSelect={() => {}} />);
    const input = screen.getByRole("combobox");
    fireEvent.change(input, { target: { value: "Inv" } });
    expect(fireEvent.keyDown(input, { key: "Enter" })).toBe(false);
    cleanup();
    render(<Picker onSelect={() => {}} name="q" />);
    const named = screen.getByRole("combobox");
    fireEvent.change(named, { target: { value: "Inv" } });
    expect(fireEvent.keyDown(named, { key: "Enter" })).toBe(true);
  });
});
