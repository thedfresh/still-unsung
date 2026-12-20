import { cleanup, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { BandHero } from "./band-hero";
import { Breadcrumbs } from "./breadcrumbs";
import { Card } from "./card";
import { DataTable } from "./data-table";
import { Pill, PillList } from "./pill";
import { SectionHeading } from "./section-heading";
import { TITLE_LINK } from "./styles";

// The shared parts of the public pages (round 3, HSA-380). Their layout at 390 px is checked in the
// browser through the pages that use them; here, what each part renders.
afterEach(cleanup);

describe("Card", () => {
  it("is a white card with a line, the card corners and shadow, and a band stripe only when asked", () => {
    const { container, rerender } = render(<Card>Invented text</Card>);
    const card = container.firstElementChild!;
    expect(card.tagName).toBe("DIV");
    for (const name of ["bg-paper", "border", "border-line", "rounded-card", "shadow-card"]) expect(card.classList).toContain(name);
    expect(card.className).not.toContain("border-l-band-bar");

    rerender(
      <Card as="article" stripe aria-label="Invented show">
        Invented text
      </Card>,
    );
    const striped = container.firstElementChild!;
    expect(striped.tagName).toBe("ARTICLE");
    expect(striped.getAttribute("aria-label")).toBe("Invented show");
    expect(striped.classList).toContain("border-l-band-bar");
  });
});

describe("Pill and PillList", () => {
  it("draws each fact as a rounded pill in a list, with the band edge when asked", () => {
    const { getByRole } = render(
      <PillList
        label="Facts"
        items={[
          { key: "a", content: "Invented fact one" },
          { key: "b", content: "Invented fact two", band: true },
        ]}
      />,
    );
    const items = within(getByRole("list", { name: "Facts" })).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Invented fact one", "Invented fact two"]);
    expect(items[0].firstElementChild!.classList).toContain("rounded-pill");
    expect(items[0].firstElementChild!.classList).toContain("border-line");
    expect(items[1].firstElementChild!.classList).toContain("border-band-bar");
  });

  it("renders nothing for no facts, and one pill alone", () => {
    expect(render(<PillList items={[]} />).container.innerHTML).toBe("");
    expect(render(<Pill>Alone</Pill>).container.textContent).toBe("Alone");
  });
});

describe("BandHero", () => {
  it("tints the page in the band's theme, with the bar, the second line, the eyebrow and the slots", () => {
    const { container, getByRole, getByText } = render(
      <BandHero theme="band-dinosaurs" band="Invented Band" kind="Concert" heading={<h1>2001-02-03</h1>} facts={<p>Invented facts</p>}>
        <nav aria-label="Views">Views</nav>
      </BandHero>,
    );
    const hero = container.firstElementChild!;
    expect(hero.classList).toContain("band-dinosaurs");
    expect(hero.classList).toContain("bg-band-bg");
    // The bar is the top border; the second line is an inset shadow inside it, not a strip of its own.
    expect(hero.classList).toContain("border-t-6");
    expect(hero.classList).toContain("border-band-bar");
    expect(hero.className).toContain("shadow-[inset_0_2px_0_var(--band-bar2)]");
    expect(getByText("Invented Band").classList).toContain("text-band-ink");
    expect(getByText("Concert")).toBeTruthy();
    expect(getByRole("heading", { level: 1 }).textContent).toBe("2001-02-03");
    expect(getByText("Invented facts")).toBeTruthy();
    expect(getByRole("navigation", { name: "Views" })).toBeTruthy();
  });
});

describe("Breadcrumbs", () => {
  it("links each step with a page, writes a step without one as text, and marks the current page", () => {
    const { getByRole } = render(
      <Breadcrumbs
        steps={[
          { name: "Places", path: "/places" },
          { name: "Invented Region", path: null },
        ]}
        current="Invented Hall"
      />,
    );
    const nav = getByRole("navigation", { name: "Breadcrumb" });
    const items = within(nav).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual(["Places›", "Invented Region›", "Invented Hall"]);
    expect(within(nav).getByRole("link", { name: "Places" }).getAttribute("href")).toBe("/places");
    expect(within(nav).getAllByRole("link")).toHaveLength(1);
    expect(items[2].getAttribute("aria-current")).toBe("page");
  });
});

describe("DataTable", () => {
  it("has a caption, one header per column, and labels each cell for the stacked phone layout", () => {
    const { getByRole } = render(
      <DataTable
        caption="Invented plays"
        columns={[
          { key: "date", label: "Date" },
          { key: "gap", label: "Gap", align: "end" },
        ]}
        rows={[
          { key: "1", cells: { date: "2001-02-03", gap: "4" } },
          { key: "2", cells: { date: "2001-02-04", gap: "0" } },
        ]}
      />,
    );
    const table = getByRole("table", { name: "Invented plays" });
    expect(within(table).getAllByRole("columnheader").map((th) => th.textContent)).toEqual(["Date", "Gap"]);
    const cells = within(table).getAllByRole("cell");
    expect(cells.map((td) => td.getAttribute("data-label"))).toEqual(["Date", "Gap", "Date", "Gap"]);
    // Under 640 px the rows and cells become blocks and the header row leaves the screen only. The
    // table styles its rows and cells (`.stack-table`, HSA-620): a cell carries only its column's classes.
    expect(table.classList).toContain("stack-table");
    expect(cells[0].getAttribute("class")).toBeNull();
    // Explicit roles keep the table semantics when the parts are display:block.
    expect(table.getAttribute("role")).toBe("table");
    expect(within(table).getAllByRole("rowgroup")).toHaveLength(2);
    expect(within(table).getAllByRole("row")).toHaveLength(3);
    expect(table.querySelector("thead")!.className).toContain("max-sm:sr-only");
    expect(cells[1].className).toContain("sm:text-right");
  });

  it("puts a row's detail in one full-width cell under it, and hides an empty cell on a phone", () => {
    const { getByRole } = render(
      <DataTable
        caption="Invented segments"
        columns={[
          { key: "what", label: "What" },
          { key: "gap", label: "Gap" },
        ]}
        rows={[{ key: "1", id: "segment-1", cells: { what: "Invented song", gap: null }, detail: <p>Invented reading</p> }]}
      />,
    );
    const table = getByRole("table", { name: "Invented segments" });
    const rows = within(table).getAllByRole("row");
    expect(rows).toHaveLength(3);
    expect(rows[1].id).toBe("segment-1");
    const detail = within(rows[2]).getByRole("cell");
    expect(detail.getAttribute("colspan")).toBe("2");
    expect(detail.textContent).toBe("Invented reading");
    // The table's styles read the marks: the row's line goes under its detail, and the detail cell
    // has no label. An empty labelled cell is hidden on a phone (`.stack-table` in globals.css).
    expect(rows[1].hasAttribute("data-joined")).toBe(true);
    expect(rows[2].hasAttribute("data-detail")).toBe(true);
    expect(detail.hasAttribute("data-label")).toBe(false);
    expect(within(rows[1]).getAllByRole("cell")[1].getAttribute("data-label")).toBe("Gap");
  });
});

describe("SectionHeading", () => {
  it("is a heading in the heading serif, at level 2 unless asked", () => {
    const { getByRole, rerender } = render(<SectionHeading id="invented">Invented section</SectionHeading>);
    const heading = getByRole("heading", { level: 2, name: "Invented section" });
    expect(heading.id).toBe("invented");
    expect(heading.classList).toContain("font-display");
    rerender(<SectionHeading level={3}>Invented part</SectionHeading>);
    expect(getByRole("heading", { level: 3, name: "Invented part" }).classList).toContain("font-display");
  });
});

describe("TITLE_LINK", () => {
  it("is plain ink, underlined only on hover and keyboard focus, with a weight of its own", () => {
    const classes = TITLE_LINK.split(" ");
    expect(classes).toEqual(expect.arrayContaining(["text-ink", "font-medium", "hover:underline", "focus-visible:underline"]));
    expect(classes).not.toContain("underline");
  });
});

describe("DataTable band stripe", () => {
  it("marks a row with the colour of the band it is given, and marks no row of a table with no band", () => {
    const columns = [{ key: "date", label: "Date" }];
    const { getAllByRole, rerender } = render(
      <DataTable
        caption="Invented plays"
        columns={columns}
        rows={[
          { key: "1", cells: { date: "2001-02-03" }, band: { slug: "roadhog", isHunterBand: true } },
          { key: "2", cells: { date: "2001-02-04" }, band: { slug: "invented-guest", isHunterBand: false } },
          { key: "3", cells: { date: "2001-02-05" }, band: null },
        ]}
      />,
    );
    const themed = (row: HTMLElement) => [...row.classList].filter((name) => name.startsWith("band-"));
    expect(getAllByRole("row").slice(1).map(themed)).toEqual([
      ["band-roadhog", "band-stripe"],
      ["band-guest-appearances", "band-stripe"],
      ["band-ad-hoc", "band-stripe"],
    ]);
    rerender(<DataTable caption="Invented plays" columns={columns} rows={[{ key: "1", cells: { date: "2001-02-03" } }]} />);
    expect(getAllByRole("row")[1].className).not.toContain("band-stripe");
  });
});
