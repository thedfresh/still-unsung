import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BAND_THEMES } from "@/lib/band-theme";
import { KIND_ROLES } from "@/lib/colour-roles";
import { BUTTON_CLASS, CARD_HEADING_CLASS, FILTER_CHIP_CLASS, SELECTED_ROW_CLASS, TOGGLE_CHIP_CLASS } from "@/components/admin/ui/styles";
import { DesignGallery } from "./design-gallery";

afterEach(cleanup);

describe("DesignGallery warm cards (HSA-525)", () => {
  const draw = () => render(<DesignGallery />);

  it("shows one inner card per heading tint, each heading in its tint", () => {
    draw();
    for (const role of KIND_ROLES) {
      const heading = screen.getByRole("heading", { level: 3, name: role.heading });
      expect(heading.className).toBe(CARD_HEADING_CLASS[role.token]);
    }
  });

  it("shows the filter chips and the toggle chips, pressed and not", () => {
    draw();
    const filters = screen.getByRole("group", { name: "Sample filters" }).querySelectorAll("button");
    const toggles = screen.getByRole("group", { name: "Sample toggles" }).querySelectorAll("button");
    for (const chip of filters) expect(chip.className).toBe(FILTER_CHIP_CLASS);
    for (const chip of toggles) expect(chip.className).toBe(TOGGLE_CHIP_CLASS);
    expect([...filters].map((chip) => chip.getAttribute("aria-pressed"))).toContain("false");
    expect([...toggles].map((chip) => chip.getAttribute("aria-pressed"))).toContain("true");
  });

  it("shows Save in gold and the dashed add button", () => {
    draw();
    expect(screen.getByRole("button", { name: "Save save" }).className).toBe(BUTTON_CLASS.save);
    expect(screen.getByRole("button", { name: "Save add" }).className).toBe(BUTTON_CLASS.add);
  });

  it("marks the selected sample row and moves the mark on a click", () => {
    draw();
    const list = screen.getByRole("list", { name: "Sample setlist" });
    expect(list.querySelectorAll("[aria-current]")).toHaveLength(1);
    const second = screen.getByRole("button", { name: "Second sample song" });
    fireEvent.click(second);
    expect(second.getAttribute("aria-current")).toBe("true");
    expect(second.className).toContain(SELECTED_ROW_CLASS);
    expect(list.querySelectorAll("[aria-current]")).toHaveLength(1);
  });
});

describe("DesignGallery band themes", () => {
  it("draws each theme in its own class, so Guest Appearances is not drawn as Ad Hoc (HSA-445)", () => {
    render(<DesignGallery />);
    for (const band of BAND_THEMES) {
      const card = screen.getByRole("heading", { level: 3, name: band.name }).closest("li")!;
      expect(card.classList).toContain(`band-${band.slug}`);
    }
  });
});
