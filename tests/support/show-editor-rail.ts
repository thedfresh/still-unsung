import { expect, type Page } from "@playwright/test";
import { waitForHydration } from "./hydrated";

/**
 * The show editor's rail (Old site, Public page, History, Stored facts). On a wide pane it is a
 * column and always shows. On a narrower pane (the landscape tablet, HSA-362) it is a drawer over
 * the setlist: a button in the top bar opens it, and its Close button closes it. A touch user
 * opens the drawer to read a tab and closes it to reach the setlist again; these helpers do the same.
 * Where the rail is a column, both do nothing.
 */
const railButton = (page: Page) => page.getByRole("button", { name: "Old site · Public page · Stored facts" });
const rail = (page: Page) => page.getByRole("region", { name: "Beside the show" });

/** True when the rail is a drawer. Waits for the editor's top bar first, so the answer is not read too early. */
async function isDrawer(page: Page): Promise<boolean> {
  await waitForHydration(page.getByRole("button", { name: "More for the show" }));
  return railButton(page).isVisible();
}

/** Open the rail's drawer, if the rail is a drawer and closed. */
export async function openRail(page: Page): Promise<void> {
  if (!(await isDrawer(page))) return;
  const button = railButton(page);
  if ((await button.getAttribute("aria-expanded")) === "true") return;
  await button.click();
  await expect(button).toHaveAttribute("aria-expanded", "true");
  await expect(rail(page)).toBeVisible();
}

/** Close the rail's drawer with its Close button, if the rail is a drawer and open. */
export async function closeRail(page: Page): Promise<void> {
  if (!(await isDrawer(page))) return;
  const button = railButton(page);
  if ((await button.getAttribute("aria-expanded")) !== "true") return;
  await rail(page).getByRole("button", { name: "Close the old site, public page, history and stored facts" }).click();
  await expect(button).toHaveAttribute("aria-expanded", "false");
  await expect(rail(page)).toBeHidden();
}
