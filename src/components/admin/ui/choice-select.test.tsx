import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { CERTAINTY, HowSure } from "@/components/admin/ui/choice-select";

// HSA-411: the admin keeps every certainty value, probable too. It replaces the browser test of
// the show editor's certainty select. The public pages are in public-certainty-words.spec.ts.

afterEach(cleanup);

describe("the certainty choice of the admin", () => {
  it("offers every value of the schema's Certainty, probable too", () => {
    expect(CERTAINTY.map(([value]) => value)).toEqual(["CONFIRMED", "PROBABLE", "POSSIBLE", "UNKNOWN"]);
  });

  it("shows a stored probable value as Probable", () => {
    render(<HowSure label="Certainty of an act" value="PROBABLE" onChange={() => {}} />);
    const select = screen.getByRole("combobox", { name: "Certainty of an act" }) as HTMLSelectElement;
    expect(select.value).toBe("PROBABLE");
    expect(screen.getByRole("option", { name: "Probable" })).toBeTruthy();
  });
});
