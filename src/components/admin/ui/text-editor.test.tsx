import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answers are the edge: the suggestions and the check of the links.
const suggestions = vi.fn();
const unmatched = vi.fn();
vi.mock("@/app/admin/picker-action", () => ({
  linkSuggestionsAction: (input: unknown) => suggestions(input),
  unmatchedLinksAction: (input: unknown) => unmatched(input),
}));

import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";

// HSA-505: the one text editor and the one Public/Private switch. Invented data only.

beforeEach(() => {
  suggestions.mockReset().mockResolvedValue({ ok: true, data: [] });
  unmatched.mockReset().mockResolvedValue({ ok: true, data: [] });
});
afterEach(cleanup);

function Harness({ start = "", links = true }: { start?: string; links?: boolean }) {
  const [value, setValue] = useState(start);
  return (
    <>
      <TextEditor label="Text of note 1 on the show" value={value} onChange={setValue} links={links} />
      <div data-testid="value">{value}</div>
    </>
  );
}

const box = () => screen.getByRole("textbox", { name: /Text of note 1 on the show/ }) as HTMLTextAreaElement;
const typeIn = (text: string) => {
  fireEvent.change(box(), { target: { value: text, selectionStart: text.length, selectionEnd: text.length } });
};

describe("the text editor", () => {
  it("shows a live preview of the Markdown, and a Write/Preview switch under 1400 px", () => {
    render(<Harness start="A **bold** claim." />);
    expect(screen.getByRole("region", { name: "Preview of note 1 on the show" }).querySelector("strong")?.textContent).toBe("bold");
    const preview = screen.getByRole("button", { name: "Preview note 1 on the show" });
    fireEvent.click(preview);
    expect(preview.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Write note 1 on the show" }));
    expect(screen.getByRole("button", { name: "Write note 1 on the show" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("suggests records after [[ and writes the wikilink on Enter", async () => {
    suggestions.mockResolvedValue({
      ok: true,
      data: [
        { key: "work-1", kind: "work", label: "Test Song", detail: "song", link: "[[song:Test Song]]" },
        { key: "person-2", kind: "person", label: "Test Person", detail: "person", link: "[[person:Test Person]]" },
      ],
    });
    render(<Harness />);
    typeIn("See [[Test");
    expect(await screen.findByRole("option", { name: /Test Song/ })).toBeTruthy();
    expect(suggestions).toHaveBeenCalledWith({ q: "Test" });
    fireEvent.keyDown(box(), { key: "ArrowDown" });
    fireEvent.keyDown(box(), { key: "Enter" });
    expect(screen.getByTestId("value").textContent).toBe("See [[person:Test Person]]");
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("writes the wikilink of a clicked suggestion, and Escape closes the list and keeps the text", async () => {
    suggestions.mockResolvedValue({ ok: true, data: [{ key: "show-1", kind: "show", label: "1978-10-14, Test Hall", detail: "show", link: "[[1978-10-14]]" }] });
    render(<Harness />);
    typeIn("[[1978");
    fireEvent.click(await screen.findByRole("option", { name: /Test Hall/ }));
    expect(screen.getByTestId("value").textContent).toBe("[[1978-10-14]]");

    typeIn("[[Test");
    await screen.findByRole("option");
    fireEvent.keyDown(box(), { key: "Escape" });
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByTestId("value").textContent).toBe("[[Test");
  });

  it("offers no suggestions for a text that holds no wikilinks", async () => {
    render(<Harness links={false} />);
    typeIn("[[Test");
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 250));
    });
    expect(suggestions).not.toHaveBeenCalled();
    expect(unmatched).not.toHaveBeenCalled();
  });

  it("lists a wikilink that matches no record after a paste, and its Fix button selects it", async () => {
    unmatched.mockResolvedValue({ ok: true, data: ["[[song:No Such Song]]"] });
    render(<Harness />);
    fireEvent.paste(box());
    typeIn("Words [[song:No Such Song]] and more");
    expect(await screen.findByText("[[song:No Such Song]]")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toContain("One link matches no record.");
    expect(unmatched).toHaveBeenCalledWith({ text: "Words [[song:No Such Song]] and more" });

    const raf = vi.spyOn(window, "requestAnimationFrame").mockImplementation((run) => (run(0), 0));
    fireEvent.click(screen.getByRole("button", { name: "Fix it: [[song:No Such Song]]" }));
    expect(box().selectionStart).toBe(6);
    expect(box().selectionEnd).toBe(6 + "[[song:No Such Song]]".length);
    raf.mockRestore();
  });

  it("drops a listed link from the list once it is out of the text", async () => {
    unmatched.mockResolvedValue({ ok: true, data: ["[[song:No Such Song]]"] });
    render(<Harness />);
    fireEvent.paste(box());
    typeIn("[[song:No Such Song]]");
    await screen.findByRole("status");
    typeIn("plain words");
    await waitFor(() => expect(screen.queryByRole("status")).toBeNull());
  });
});

describe("the Public/Private switch", () => {
  it("has the same two words on every note, and reports the choice", () => {
    const onChange = vi.fn();
    render(<VisibilitySwitch title="note 1 on the show" value={false} onChange={onChange} />);
    const group = screen.getByRole("radiogroup", { name: "Who sees note 1 on the show" });
    expect(group.textContent).toContain("Private");
    expect(group.textContent).toContain("Public");
    expect((screen.getByRole("radio", { name: "Private" }) as HTMLInputElement).checked).toBe(true);
    fireEvent.click(screen.getByRole("radio", { name: "Public" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});
