import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { EvidenceDisclosure } from "./evidence-disclosure";

afterEach(cleanup);

const base = { choice: { kind: "own" } as const, onChoice: () => {}, recent: [], covers: "for every change on this list", note: "Invented note." };

describe("EvidenceDisclosure", () => {
  it("always names the choice on a bar that saves at once (HSA-435)", () => {
    render(<EvidenceDisclosure {...base} />);
    expect(screen.getByText("my own knowledge").className).not.toContain("hidden");
  });

  it("says only Evidence from 900 to 1279 px on the draft bar, whose review names the choice", () => {
    render(<EvidenceDisclosure {...base} compact />);
    expect(screen.getByText("my own knowledge").className).toContain("split:max-xl:hidden");
  });
});
