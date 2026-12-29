import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { FeatureBlock, type FeaturedShow } from "./feature-block";

afterEach(cleanup);

// Invented shows only.
const firm: FeaturedShow["date"] = {
  dateYear: 1983,
  dateMonth: 9,
  dateDay: 24,
  dateEndYear: null,
  dateEndMonth: null,
  dateEndDay: null,
  dateAsWritten: null,
  dateCertainty: "CONFIRMED",
};

describe("FeatureBlock: the one entry of a page", () => {
  it("draws a bar in the band's colour, the date in words as a link to the show, then the page's lines in order", () => {
    const { container, getByRole } = render(
      <FeatureBlock show={{ slug: "1983-09-24-invented-hall", date: firm }} theme="band-dinosaurs" lines={["Invented Hall, Testville, CA", <span key="b">Invented Band, set 1</span>]} />,
    );
    const block = container.querySelector("[data-feature-block]")!;
    expect(block.classList).toContain("band-dinosaurs");
    expect(block.classList).toContain("border-band-bar");
    const link = getByRole("link", { name: "September 24, 1983" });
    expect(link.getAttribute("href")).toBe("/shows/1983-09-24-invented-hall");
    expect(link.querySelector("time")?.getAttribute("dateTime")).toBe("1983-09-24");
    // The date is the large line, in the heading serif.
    expect(link.closest("p")?.className).toContain("font-display");
    const lines = [...block.children].slice(1).map((line) => line.textContent);
    expect(lines).toEqual(["Invented Hall, Testville, CA", "Invented Band, set 1"]);
  });

  it("names one of two shows on a date by its time", () => {
    const { getByRole } = render(<FeatureBlock show={{ slug: "1983-09-24-late", date: firm, timeText: "Late" }} theme="band-robert-hunter" />);
    expect(getByRole("link").textContent).toBe("September 24, 1983 (Late)");
  });

  it("keeps the doubt mark of a possible date, and writes the date as text when the show has no page", () => {
    const { container, queryByRole } = render(<FeatureBlock show={{ slug: null, date: { ...firm, dateCertainty: "POSSIBLE" } }} theme="band-robert-hunter" />);
    expect(queryByRole("link")).toBeNull();
    expect(container.textContent).toContain("September 24, 1983");
    expect(container.textContent).toContain("?Possible date");
  });
});
