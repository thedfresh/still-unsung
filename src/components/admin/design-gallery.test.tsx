import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BAND_THEMES } from "@/lib/band-theme";
import { DesignGallery } from "./design-gallery";

afterEach(cleanup);

describe("DesignGallery band themes", () => {
  it("draws each theme in its own class, so Guest Appearances is not drawn as Ad Hoc (HSA-445)", () => {
    render(<DesignGallery />);
    for (const band of BAND_THEMES) {
      const card = screen.getByRole("heading", { level: 3, name: band.name }).closest("li")!;
      expect(card.classList).toContain(`band-${band.slug}`);
    }
  });
});
