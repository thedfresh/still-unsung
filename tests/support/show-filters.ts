import type { Locator } from "@playwright/test";
import type { Page } from "./e2e";

/** The shows page's finder form (HSA-592), the same at every width. */
export function filterForm(page: Page): Locator {
  return page.getByRole("search", { name: "Find shows" });
}

/** Tick or untick a band chip, a check box in the finder. */
export async function chooseBand(page: Page, label: string, on = true): Promise<void> {
  const box = filterForm(page).getByRole("checkbox", { name: new RegExp(`^${label}`) });
  if (on) await box.check({ force: true });
  else await box.uncheck({ force: true });
}
