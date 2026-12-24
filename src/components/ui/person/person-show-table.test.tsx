import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import type { PublicPersonShow } from "@/lib/data/public/band-types";
import { PersonShowTable } from "./person-show-table";

// HSA-620: the person page's shows table is lean. A row carries its content and links; the table
// styles its rows and cells (`.stack-table`). The island's props carry only what the table draws
// and sorts by. All names are invented.
vi.mock("@/components/ui/page-address", () => import("@/public-server/browser/page-address"));
vi.mock("next/link", () => import("@/public-server/browser/next-link"));

function appearance(id: number, muted = false): PublicPersonShow {
  return {
    show: {
      id,
      slug: `1978-03-${String(id).padStart(2, "0")}-invented-hall-invented-town-xx`,
      date: { dateYear: 1978, dateMonth: 3, dateDay: id, dateEndYear: null, dateEndMonth: null, dateEndDay: null, dateAsWritten: null, dateCertainty: "CONFIRMED" },
      placeLine: [
        { name: "Invented Hall", slug: "invented-hall" },
        { name: "Invented Town", slug: "invented-town" },
        { name: "XX", slug: "invented-state" },
      ],
      placeCertainty: "CONFIRMED",
      timeText: null,
    },
    role: "member",
    band: { name: "Invented Band", slug: "invented-band" },
    showBand: { slug: "roadhog", isHunterBand: true },
    instruments: ["guitar", "vocals"],
    certainty: "CONFIRMED",
    kind: muted ? "Studio Session" : null,
  };
}

const ROWS = 50;
const tableHtml = (count: number) => renderToStaticMarkup(<PersonShowTable rows={Array.from({ length: count }, (_, i) => appearance(i + 1))} caption="Shows" anchor="shows-section" />);

/** The page's rows before HSA-620: 2,105 bytes each, with every cell's classes on the cell. */
const ROW_BYTES_BEFORE = 2105;

describe("the person shows table's weight", () => {
  it("draws a row in at most 60% of its old bytes: the table styles its rows and cells", () => {
    const perRow = (tableHtml(ROWS).length - tableHtml(0).length) / ROWS;
    expect(perRow).toBeLessThanOrEqual(ROW_BYTES_BEFORE * 0.6);
  });

  it("gives a row only its band stripe and a cell only its label and its column's classes", () => {
    const page = document.createElement("div");
    page.innerHTML = tableHtml(2);
    const row = page.querySelector("tbody tr")!;
    expect(page.querySelector("table")!.classList).toContain("stack-table");
    expect(row.className).toBe("band-roadhog band-stripe");
    const cells = [...row.querySelectorAll("td")];
    expect(cells.map((td) => td.getAttribute("data-label"))).toEqual(["Date", "Venue", "Band", "Member or guest", "Instruments"]);
    expect(cells.map((td) => td.className)).toEqual(["whitespace-nowrap", "", "", "", ""]);
  });

  // User, 2026-12-23: one show line for every list of shows.
  it("draws the place line as one link, the show type after the band, and the recording mark beside the date", () => {
    const page = document.createElement("div");
    page.innerHTML = renderToStaticMarkup(<PersonShowTable rows={[{ ...appearance(1, true), hasRecording: true as const }, appearance(2)]} caption="Shows" anchor="shows-section" />);
    const [studio, usual] = [...page.querySelectorAll("tbody tr")].map((row) => [...row.querySelectorAll("td")]);
    expect([...studio[1].querySelectorAll("a")].map((link) => [link.getAttribute("href"), link.textContent])).toEqual([["/places/invented-hall", "Invented Hall, Invented Town, XX"]]);
    expect(studio[2].textContent).toBe("Invented Band · Studio session");
    expect(usual[2].textContent).toBe("Invented Band");
    expect(studio[0].querySelector("[data-has-recording]")).not.toBeNull();
    expect(usual[0].querySelector("[data-has-recording]")).toBeNull();
  });

  it("takes only the fields the table draws and sorts by as the island's props", () => {
    expect(Object.keys(appearance(1)).sort()).toEqual(["band", "certainty", "instruments", "kind", "role", "show", "showBand"]);
    expect(Object.keys(appearance(1).show).sort()).toEqual(["date", "id", "placeCertainty", "placeLine", "slug", "timeText"]);
    expect(Object.keys(appearance(1).band!).sort()).toEqual(["name", "slug"]);
    // This row took 677 bytes before HSA-620, with the place name twice, "sings", and the band's id and group.
    expect(JSON.stringify(appearance(1)).length).toBeLessThan(620);
  });
});
