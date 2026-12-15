import { readFileSync } from "node:fs";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { IndexGrid } from "@/components/admin/index/index-grid";
import { JobCard, JobFrame } from "@/components/admin/job-frame";
import { ADMIN_CARD_CLASS } from "@/components/admin/ui/styles";

// HSA-541: Changes and Settings in the admin's look. Each page sits on the sand ground of the frame:
// the job's title with its tabs as chips, then white cards and the index grid for its lists
// (previews, drafts, rules, the log, users, tokens, lists, the settings). No list pane sits beside
// them any more. Invented data only.

afterEach(cleanup);

describe("a job page", () => {
  it("puts the title and the tabs as chips on the sand, then the page's cards and grids", () => {
    render(
      <JobFrame job="changes" active="drafts" title="Changes" intro="The unsaved work that you kept.">
        <JobCard id="a-card" title="A card">
          <p>Inside the card.</p>
        </JobCard>
        <IndexGrid label="Your drafts" columns={[{ key: "draft", label: "Draft of", width: "minmax(0px, 1fr)" }]} current={null} rows={[{ id: 0, cells: { draft: "Show 1980-01-02" } }]} />
      </JobFrame>,
    );
    const main = screen.getByRole("main", { name: "Changes" });
    // No white pane: the page is on the frame's sand ground.
    expect(main.className).not.toContain("bg-editing");
    expect(within(main).getByRole("heading", { level: 1 }).textContent).toBe("Changes");
    expect(within(screen.getByRole("navigation", { name: "Changes" })).getByRole("link", { name: "Drafts" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("region", { name: "A card" }).className).toContain("shadow-soft");
    const grid = screen.getByRole("table", { name: "Your drafts" });
    expect(grid.className.split(" ")).toEqual(expect.arrayContaining(ADMIN_CARD_CLASS.split(" ")));
    expect(within(grid).getByRole("columnheader").textContent).toBe("Draft of");
  });

  it("says a form's error in a message at the top", () => {
    render(
      <JobFrame job="settings" active="/admin/users" title="Settings" error="Check the email and the role.">
        <p>Users</p>
      </JobFrame>,
    );
    expect(screen.getByRole("alert").textContent).toBe("Check the email and the role.");
  });
});

/** The Changes and Settings pages, and the lists they hold on the grid. */
const PAGES: ReadonlyArray<[string, boolean]> = [
  ["changes/page.tsx", true],
  ["changes/pending/page.tsx", true],
  ["changes/pending/[id]/page.tsx", false],
  ["changes/drafts/page.tsx", true],
  ["changes/[id]/undo/page.tsx", false],
  ["rules/page.tsx", true],
  ["settings/page.tsx", true],
  ["lists/page.tsx", true],
  ["lists/[list]/page.tsx", false],
  ["users/page.tsx", true],
  ["tokens/page.tsx", true],
  ["account/page.tsx", false],
  ["import-rules/page.tsx", false],
  ["design/page.tsx", false],
];

describe("the Changes and Settings pages", () => {
  it.each(PAGES)("%s is a job page, its list on the index grid", (file, grid) => {
    const text = readFileSync(`src/app/admin/(frame)/${file}`, "utf8");
    expect(/<(JobPage|SettingsShell)\b/.test(text)).toBe(true);
    expect(text).not.toContain("AdminShell");
    if (grid) expect(text).toContain("<IndexGrid");
  });

  it("leave home a forward to Shows, with no page of its own", () => {
    expect(readFileSync("src/app/admin/(frame)/page.tsx", "utf8")).toContain('<AdminForward from="/admin" />');
  });
});
