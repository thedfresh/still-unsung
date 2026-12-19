import type { Locator } from "@playwright/test";
import { expect, type Page } from "./e2e";

/** The shows page's pill row (HSA-593), the same at every width. */
export function filterBar(page: Page): Locator {
  return page.getByRole("search", { name: "Find shows" });
}

/** A pill's panel: "Years", "Band" or "Kind of show". */
export function pillPanel(page: Page, name: "Years" | "Band" | "Kind of show"): Locator {
  return page.getByRole("dialog", { name });
}

const PILL_KEYS = { Years: "years", Band: "bands", "Kind of show": "kinds" } as const;

/**
 * Open a pill's panel. A pill's words change with its value, so the pill is found by its mark. The
 * first click can land before the page's script runs: click again until the panel opens.
 */
export async function openPill(page: Page, name: "Years" | "Band" | "Kind of show"): Promise<Locator> {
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

/** Tick or untick a band in the Band panel, then close the panel. */
export async function chooseBand(page: Page, label: string, on = true): Promise<void> {
  const panel = await openPill(page, "Band");
  const box = panel.getByRole("checkbox", { name: new RegExp(`^${label}`) });
  if (on) await box.check();
  else await box.uncheck();
  await closePanel(panel);
}
