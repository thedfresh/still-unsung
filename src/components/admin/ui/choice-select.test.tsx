import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { HowSure } from "@/components/admin/ui/choice-select";

/** The values of the schema's `Certainty` enum, read from the schema file: the source of the values. */
function schemaCertainty(): string[] {
  const block = /enum Certainty \{([^}]*)\}/.exec(readFileSync("prisma/schema.prisma", "utf8"))?.[1] ?? "";
  return block
    .split("\n")
    .map((line) => line.replace(/\/\/.*$/, "").trim())
    .filter(Boolean);
}

// HSA-411: the admin keeps every certainty value, probable too. It replaces the browser test of
// the show editor's certainty select. The public pages are in public-certainty-words.spec.ts.

afterEach(cleanup);

const select = (label: string) => screen.getByRole("combobox", { name: label }) as HTMLSelectElement;

describe("the certainty choice of the admin", () => {
  it("offers, as the select every editor draws, one option for each value of the schema's Certainty", () => {
    // The default options are what a page passes in when it names none. The schema's enum is the source.
    render(<HowSure label="Certainty of an act" value="CONFIRMED" onChange={() => {}} />);
    expect(Array.from(select("Certainty of an act").options).map((option) => option.value)).toEqual(schemaCertainty());
    expect(schemaCertainty()).toContain("PROBABLE");
    expect(screen.getByRole("option", { name: "Probable" })).toBeTruthy();
  });

  it("shows a stored probable value as Probable", () => {
    render(<HowSure label="Certainty of an act" value="PROBABLE" onChange={() => {}} />);
    expect(select("Certainty of an act").value).toBe("PROBABLE");
    expect(select("Certainty of an act").selectedOptions[0].textContent).toBe("Probable");
  });

  it("shows only the options a page passes in", () => {
    render(<HowSure label="Certainty of an act" value="PROBABLE" onChange={() => {}} options={[["PROBABLE", "Probable"]]} />);
    expect(Array.from(select("Certainty of an act").options).map((option) => option.value)).toEqual(["PROBABLE"]);
  });
});
