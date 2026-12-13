import { seedSignedInUser } from "../support/auth-fixtures";
import { expect, test } from "../support/e2e";

// HSA-501: the fact line, the cite popover and the source in hand, on the admin design page. What each
// part does in each state is in `fact-line.test.tsx` and `cite-popover.test.tsx`. Invented data only.

test("the design page shows the fact line, the cite popover and the source in hand", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/design");
  await expect(page.getByRole("heading", { name: "Colour roles" })).toBeVisible();

  // The how-sure word opens its four levels as a keyboard menu.
  const word = page.getByRole("button", { name: "Probable, how sure: the place (gallery)" });
  await word.focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitemradio")).toHaveText(["Confirmed", "Probable", "Possible", "Not known"]);
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("button", { name: "Not known, how sure: the place (gallery)" })).toBeFocused();

  // The cite mark opens the popover by the fact; Escape closes it and returns to the mark.
  const mark = page.getByRole("button", { name: "Cite the date of the show (gallery, try it)" });
  await mark.click();
  const popover = page.getByRole("dialog", { name: "Cite the date of the show (gallery, try it)" });
  await expect(popover).toBeVisible();
  await expect(popover).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(popover).toBeHidden();
  await expect(mark).toBeFocused();

  // With a source in hand, the blue strip shows and one click cites it.
  await page.getByRole("button", { name: "Keep a sample source in hand" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Citing: An invented notebook" })).toBeVisible();
  await page.getByRole("button", { name: "Cite the date of the show (gallery, try it) from An invented notebook" }).click();
  await expect(page.getByRole("button", { name: "Cited 1: the date of the show (gallery, try it)" })).toBeVisible();
  await page.getByRole("button", { name: "Stop citing it" }).click();
  await expect(page.getByText("Citing: An invented notebook")).toBeHidden();
});
