import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SaveBar } from "./save-bar";

// HSA-434: the shared save bar counts the changes, and "Review and save" opens the review.

afterEach(cleanup);

const bar = (count: number, over: Partial<Parameters<typeof SaveBar>[0]> = {}) => {
  const onReview = vi.fn();
  const onDiscard = vi.fn();
  const view = render(<SaveBar count={count} choice={{ kind: "own" }} onChoice={() => {}} recent={[]} onDiscard={onDiscard} onReview={onReview} {...over} />);
  return { ...view, onReview, onDiscard };
};

describe("SaveBar", () => {
  it("says how many changes wait and keeps Review and save for the review, also for one change", () => {
    const { getByRole, onReview } = bar(1);
    expect(getByRole("region", { name: "Unsaved changes" }).textContent).toContain("1 unsaved change");
    fireEvent.click(getByRole("button", { name: "Review and save" }));
    expect(onReview).toHaveBeenCalledTimes(1);
  });

  it("says how many problems the last save left, and the Show link scrolls to them (HSA-472)", () => {
    const onShowProblems = vi.fn();
    const { getByRole } = bar(0, { unsaved: true, problemCount: 1, onShowProblems });
    expect(getByRole("alert").textContent).toContain("1 problem with the last save.");
    fireEvent.click(getByRole("button", { name: "Show it" }));
    expect(onShowProblems).toHaveBeenCalledTimes(1);
  });

  it("names several problems, and shows no alert when the last save left none", () => {
    const { getByRole, queryByRole, rerender } = bar(0, { unsaved: true, problemCount: 2, onShowProblems: () => {} });
    expect(getByRole("alert").textContent).toContain("2 problems with the last save.");
    rerender(<SaveBar count={0} choice={{ kind: "own" }} onChoice={() => {}} recent={[]} onDiscard={() => {}} onReview={() => {}} />);
    expect(queryByRole("alert")).toBeNull();
  });

  it("disables Discard and Review and save when no change waits", () => {
    const { getByRole } = bar(0);
    expect(getByRole("button", { name: "Discard" }).hasAttribute("disabled")).toBe(true);
    expect(getByRole("button", { name: "Review and save" }).hasAttribute("disabled")).toBe(true);
  });
});
