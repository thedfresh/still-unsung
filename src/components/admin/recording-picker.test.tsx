import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The server's answer is the edge: the recordings of the shows on a date.
const searchRecordingsAction = vi.fn();
vi.mock("@/app/admin/picker-action", () => ({
  searchRecordingsAction: (input: unknown) => searchRecordingsAction(input),
}));

import { RecordingPicker } from "@/components/admin/recording-picker";

// HSA-504: the recording picker draws the one picker line, and the focus follows it.

beforeEach(() => {
  searchRecordingsAction.mockReset().mockResolvedValue({ ok: true, data: [{ id: 7, label: "1978-05-23 Invented Hall, audience tape" }] });
});
afterEach(cleanup);

describe("the focus", () => {
  it("goes into the search field when Find opens it", () => {
    render(<RecordingPicker value={null} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    expect(document.activeElement).toBe(screen.getByRole("combobox", { name: "Search recording by show date" }));
  });

  it("returns to the line after a pick", async () => {
    const onChange = vi.fn();
    render(<RecordingPicker value={null} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    fireEvent.change(screen.getByRole("combobox", { name: "Search recording by show date" }), { target: { value: "1978-05-23" } });
    const list = await screen.findByRole("listbox", { name: "Matching recordings" });
    fireEvent.click(within(list).getByRole("option", { name: /Invented Hall/ }));
    expect(onChange).toHaveBeenCalledWith({ id: 7, label: "1978-05-23 Invented Hall, audience tape" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Find recording" })));
  });

  it("returns to the line after Escape", async () => {
    render(<RecordingPicker value={null} onChange={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Find recording" }));
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Search recording by show date" }), { key: "Escape" });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: "Find recording" })));
  });
});
