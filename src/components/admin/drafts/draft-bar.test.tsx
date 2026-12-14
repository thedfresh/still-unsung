import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DraftBar } from "@/components/admin/drafts/draft-bar";

// HSA-434, HSA-472: the draft's part of the save bar. Discard asks first; a draft with changes that
// build no edit yet says "Some unsaved changes"; one change saves from the bar.

afterEach(cleanup);

function bar(over: Partial<Parameters<typeof DraftBar>[0]> = {}) {
  const onDiscard = vi.fn();
  const onReview = vi.fn();
  const onSaveOne = vi.fn();
  render(<DraftBar count={2} choice={{ kind: "own" }} onChoice={() => {}} recent={[]} pending={false} reviewing={false} onDiscard={onDiscard} onReview={onReview} onSaveOne={onSaveOne} {...over} />);
  return { onDiscard, onReview, onSaveOne };
}

/** The bar's count line, as the text reads: the word "unsaved" is there for every width. */
const countLine = () => (document.querySelector("[role='region'] p.whitespace-nowrap")?.textContent ?? "").replace(/\s+/g, " ").trim();

describe("Discard", () => {
  it("asks first, and Keep the draft goes back without a discard", () => {
    const { onDiscard } = bar();
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Yes, discard 2 changes" })).toBeTruthy();
    // While the question is open, Review and save waits.
    expect((screen.getByRole("button", { name: "Review and save" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "Keep the draft" }));
    expect(onDiscard).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
  });

  it("discards on Yes, and asks again for the next discard", () => {
    const { onDiscard } = bar({ count: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    fireEvent.click(screen.getByRole("button", { name: "Yes, discard 1 change" }));
    expect(onDiscard).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Discard" })).toBeTruthy();
  });
});

describe("the count", () => {
  it("says No unsaved changes and disables Discard when nothing waits", () => {
    bar({ count: 0 });
    expect(countLine()).toBe("No unsaved changes");
    expect((screen.getByRole("button", { name: "Discard" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("turns Discard off when it would drop nothing: the lyric page with changes only on its show (HSA-517)", () => {
    bar({ count: 2, discardLabel: "Discard the lyric changes", discardable: false });
    expect((screen.getByRole("button", { name: "Discard the lyric changes" }) as HTMLButtonElement).disabled).toBe(true);
    // The show's changes still save from the page.
    expect((screen.getByRole("button", { name: "Review and save" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("says Some unsaved changes for a credit that builds no edit yet, and keeps Discard and Review on", () => {
    bar({ count: 0, unsaved: true });
    expect(countLine()).toBe("Some unsaved changes");
    expect((screen.getByRole("button", { name: "Discard" }) as HTMLButtonElement).disabled).toBe(false);
    expect((screen.getByRole("button", { name: "Review and save" }) as HTMLButtonElement).disabled).toBe(false);
  });

  it("offers Save 1 change for one change and Review and save for more", () => {
    const one = bar({ count: 1 });
    fireEvent.click(screen.getByRole("button", { name: "Save 1 change" }));
    expect(one.onSaveOne).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("button", { name: "Review and save" })).toBeNull();
    cleanup();
    bar({ count: 2 });
    expect(screen.queryByRole("button", { name: "Save 1 change" })).toBeNull();
    expect(screen.getByRole("button", { name: "Review and save" })).toBeTruthy();
  });
});
