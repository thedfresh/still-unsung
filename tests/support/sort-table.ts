import type { Locator, Page } from "@playwright/test";

/**
 * Sort a record page's table by a column (HSA-557), as a reader does at this width: from 640 px up
 * by the column's heading, on a phone by the "Sort by:" line that stands in for the hidden headings.
 */
export async function sortTableBy(page: Page, table: Locator, column: string, project: string): Promise<void> {
  if (project === "phone") {
    await page.locator("p").filter({ hasText: /^Sort by:/ }).getByRole("button", { name: new RegExp(`^${column}`) }).click();
  } else {
    await table.getByRole("columnheader", { name: column }).getByRole("button").click();
  }
}

/** The text of one column's cells, top to bottom (`index` from 0). */
export function columnText(table: Locator, index: number): Promise<string[]> {
  return table.locator("tbody tr").evaluateAll((rows, at) => rows.map((row) => row.querySelectorAll("td")[at]?.textContent?.trim() ?? ""), index);
}
