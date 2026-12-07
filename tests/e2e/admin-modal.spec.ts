import AxeBuilder from "@axe-core/playwright";
import { randomBytes } from "node:crypto";
import { expect, test } from "../support/e2e";
import { query, seedSignedInUser } from "../support/auth-fixtures";
import { WCAG } from "../support/lyric-work-seed";

// HSA-408: Review and save opens in one modal frame. The page behind is dimmed and inert, Escape
// and the × close it, and focus returns to the button that opened it. Invented data only.

for (const size of [
  { name: "desktop", width: 1280, height: 800 },
  { name: "iPad", width: 820, height: 1180 },
]) {
  test(`Review and save is a modal at ${size.name} width`, async ({ page, context, baseURL }) => {
    const admin = await seedSignedInUser("ADMIN");
    const [entity] = await query<{ id: number }>(`INSERT INTO entities (kind) VALUES ('PERSON') RETURNING id`);
    const suffix = randomBytes(4).toString("hex");
    await query(`INSERT INTO people (id, name, key, slug, "updatedAt") VALUES ($1, $2, $3, $4, now())`, [entity.id, "Modal Test Person", `modal-${suffix}`, `modal-test-person-${suffix}`]);
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
    await page.setViewportSize({ width: size.width, height: size.height });

    await page.goto(`/admin/people/${entity.id}`);
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Modal Renamed Person");
    const opener = page.getByRole("button", { name: "Save", exact: true });
    await opener.click();

    const modal = page.getByRole("dialog", { name: "Review the changes" });
    await expect(modal).toBeVisible();
    // Focus starts on the main action, inside the modal.
    await expect(modal.getByRole("button", { name: /^Save/ })).toBeFocused();
    // The page behind is inert: a click on its link does nothing, and no field takes focus.
    await expect(page.getByRole("textbox", { name: "Name", exact: true })).toBeDisabled();
    expect(await page.evaluate(() => document.querySelector("dialog")?.matches(":modal"))).toBe(true);
    await expect(page.getByRole("link", { name: "People" }).first()).not.toBeFocused();
    await page.getByRole("link", { name: "People" }).first().click({ force: true });
    await expect(page).toHaveURL(new RegExp(`/admin/people/${entity.id}$`));
    await expect(modal).toBeVisible();
    expect((await new AxeBuilder({ page }).withTags(WCAG).analyze()).violations).toEqual([]);

    await page.keyboard.press("Escape");
    await expect(modal).toBeHidden();
    await expect(opener).toBeFocused();

    // The × closes it too.
    await opener.click();
    await expect(modal).toBeVisible();
    await modal.getByRole("button", { name: "Close" }).click();
    await expect(modal).toBeHidden();
  });
}
