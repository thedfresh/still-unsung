import { describe, expect, it } from "vitest";
import { BUTTON_CLASS, LINK_CLASS } from "@/components/admin/ui/styles";
import { INDEX_LINK_CLASS } from "@/components/admin/index/index-parts";

describe("admin control styles (HSA-525)", () => {
  it("gives gold to Save only: no other button and no link uses it", () => {
    for (const [name, classes] of Object.entries(BUTTON_CLASS)) {
      if (name === "save") expect(classes).toContain("bg-gold");
      else expect(classes).not.toMatch(/gold/);
    }
    expect(LINK_CLASS).not.toMatch(/gold/);
    expect(INDEX_LINK_CLASS).not.toMatch(/gold/);
  });
});
