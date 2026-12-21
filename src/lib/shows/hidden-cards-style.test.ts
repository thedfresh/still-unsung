import { describe, expect, it } from "vitest";
import { hiddenCardsStyle, type ShowFlags } from "./show-filters";

const flag = (id: number) => ({ id }) as ShowFlags;
const sections = [
  { key: "1975", ids: [1] },
  { key: "1980", ids: [2, 3] },
];

describe("hiddenCardsStyle and the list's key (HSA-638)", () => {
  const style = (...shown: number[]) => hiddenCardsStyle([1, 2, 3].map(flag), new Set(shown), sections);

  it("hides the key when no card is left, and keeps it while one is", () => {
    expect(style()).toContain('[data-setlist-key="list"]');
    expect(style(3)).not.toContain("data-setlist-key");
    expect(style(1, 2, 3)).toBeNull();
  });
});
