import type { Locator } from "@playwright/test";
import { expect, type Page } from "./e2e";

/** The shows page's pill row (HSA-593), the same at every width. */
export function filterBar(page: Page): Locator {
  return page.getByRole("search", { name: "Find shows" });
}

/** The pills that open a panel. */
type PanelPill = "Dates" | "Band" | "Kind of show";

/** A pill's panel: "Dates" (HSA-672), "Band" or "Kind of show". */
export function pillPanel(page: Page, name: PanelPill): Locator {
  return page.getByRole("dialog", { name });
}

const PILL_KEYS = { Dates: "dates", Band: "bands", "Kind of show": "kinds" } as const;

/**
 * Open a pill's panel. A pill's words change with its value, so the pill is found by its mark. The
 * first click can land before the page's script runs: click again until the panel opens.
 */
export async function openPill(page: Page, name: PanelPill): Promise<Locator> {
  const panel = pillPanel(page, name);
  await expect(async () => {
    if (!(await panel.isVisible())) await filterBar(page).locator(`[data-pill="${PILL_KEYS[name]}"]`).click();
    await expect(panel).toBeVisible({ timeout: 1000 });
  }).toPass();
  return panel;
}

/**
 * Close a pill's panel with its button: Done on a tablet or desktop, the sheet's "Show N shows" (or
 * "No show matches") on a phone (HSA-598).
 */
export async function closePanel(panel: Locator): Promise<void> {
  await panel.getByRole("button", { name: /^(Done|Show \d[\d,]* shows?|No show matches)$/ }).click();
}

/** The pill row's Dates pill: its words name the dates in use ("1978", "May 1978", "May 8"), else "Dates". */
export function datesPill(page: Page): Locator {
  return filterBar(page).locator('[data-pill="dates"]');
}

/** Click a year of the Dates picker (HSA-672), opening it first. The panel stays open. */
export async function pickYear(page: Page, year: number): Promise<Locator> {
  const panel = (await pillPanel(page, "Dates").isVisible()) ? pillPanel(page, "Dates") : await openPill(page, "Dates");
  await panel.getByRole("button", { name: new RegExp(`^${year}, `) }).click();
  return panel;
}

/** Type a date in the Dates picker and press Enter: the picker closes. */
export async function typeDate(page: Page, text: string): Promise<void> {
  const panel = await openPill(page, "Dates");
  await panel.getByRole("searchbox", { name: "Type a date" }).fill(text);
  await panel.getByRole("searchbox", { name: "Type a date" }).press("Enter");
  await expect(panel).toBeHidden();
}

/** Tick or untick a band in the Band panel, then close the panel. */
export async function chooseBand(page: Page, label: string, on = true): Promise<void> {
  const panel = await openPill(page, "Band");
  const box = panel.getByRole("checkbox", { name: new RegExp(`^${label}`) });
  if (on) await box.check();
  else await box.uncheck();
  await closePanel(panel);
}
