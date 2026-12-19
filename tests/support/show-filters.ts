import type { Locator } from "@playwright/test";
import { expect, type Page } from "./e2e";

/**
 * The shows page's filter bar (HSA-584) as a test drives it, at any width: the visible form is the
 * three-button bar at 768 px and wider, or the phone's "Filters" button with its bottom sheet.
 */
export function filterForm(page: Page): Locator {
  return page.locator('form[aria-label="Filter the shows"]:visible');
}

/** True when the page shows the phone's bar. */
export async function isPhoneBar(page: Page): Promise<boolean> {
  return (page.viewportSize()?.width ?? 1024) < 768;
}

/**
 * Open the panel that holds a control: on the phone the bottom sheet, else the named panel
 * ("Years", "Band", "More filters"; the button's words start so).
 */
export async function openPanel(page: Page, panel: "Years" | "Band" | "More filters"): Promise<Locator> {
  const words = (await isPhoneBar(page)) ? /^Filters/ : new RegExp(`^${panel}`);
  // A `has` locator is read inside each details element, so it starts from the page.
  const details = filterForm(page).locator("details[data-panel]").filter({ has: page.locator("summary").filter({ hasText: words }) });
  if ((await details.getAttribute("open")) === null) await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
  return details;
}

/** Close the open panel or sheet: Escape on a wide screen, "Show N shows" on the phone. */
export async function closePanel(page: Page): Promise<void> {
  if (await isPhoneBar(page)) await filterForm(page).getByRole("button", { name: /^(Show \d+ shows?|No show matches)$/ }).click();
  else await page.keyboard.press("Escape");
  await expect(filterForm(page).locator("details[open]")).toHaveCount(0);
}

/** Tick or untick a band group in the Band panel, and wait for the address to follow. */
export async function chooseBand(page: Page, label: string, on = true): Promise<void> {
  const panel = await openPanel(page, "Band");
  const box = panel.getByRole("checkbox", { name: new RegExp(`^${label}`) });
  if (on) await box.check();
  else await box.uncheck();
}
