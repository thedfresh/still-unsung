import { expect, test, type Page } from "../support/e2e";
import { countPasskeys, seedSignedInUser } from "../support/auth-fixtures";


/** A virtual passkey device in the browser, so the tests run the real WebAuthn steps. */
async function addVirtualAuthenticator(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
}

test("a signed-in user adds a passkey, then signs in with it", async ({ page, context, baseURL }) => {
  const admin = await seedSignedInUser("ADMIN");
  await addVirtualAuthenticator(page);
  await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  await page.goto("/admin/account");
  await page.getByRole("button", { name: "Add a passkey" }).click();
  await expect(page).toHaveURL(/\/admin\/account\?passkey=added$/);
  await expect(page.getByText("The passkey is added.")).toBeVisible();
  await expect.poll(() => countPasskeys(admin.id)).toBe(1);

  // Sign out by dropping the session, then sign in with the passkey alone.
  await context.clearCookies({ name: "authjs.session-token" });
  await page.goto("/admin/sign-in");
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page).toHaveURL(/\/admin\/shows$/);
  // Who is signed in is in the top bar's menu (HSA-526).
  await page.getByRole("button", { name: /^Settings and Changes/ }).click();
  await expect(page.getByText(`Signed in as ${admin.email}`)).toBeVisible();
});
