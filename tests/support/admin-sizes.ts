import { seedSignedInUser } from "./auth-fixtures";
import { test } from "./e2e";

/** The three sizes of the admin redesign: the iPad landscape, a desktop and a large desktop. */
export const ADMIN_SIZES = [
  { name: "iPad landscape", width: 1180, height: 820 },
  { name: "desktop", width: 1440, height: 900 },
  { name: "large desktop", width: 1920, height: 1080 },
];

/** Run the tests of this describe block at one size, signed in as an admin. The sizes come from the test, so only the desktop project runs them. */
export function signInAdminAtSize(size: (typeof ADMIN_SIZES)[number]) {
  test.use({ viewport: { width: size.width, height: size.height } });
  test.beforeEach(async ({ context, baseURL }, testInfo) => {
    test.skip(testInfo.project.name !== "desktop", "The sizes are set by this test, not by the project.");
    const admin = await seedSignedInUser("ADMIN");
    await context.addCookies([{ name: "authjs.session-token", value: admin.sessionToken, url: baseURL! }]);
  });
}
