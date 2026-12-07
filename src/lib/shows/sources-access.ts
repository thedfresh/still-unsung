import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";

/**
 * Whether the reader may see a show's Sources view (`?view=sources`, HSA-419): a signed-in admin
 * only. It uses `getCurrentUser`, the one way the admin reads the user. Only the request for the
 * Sources view calls it, so the Compact and Complete views never read the session and the same
 * HTML goes to every reader. A refusal (a bad token, too many tries) counts as "not signed in".
 */
export async function mayViewSources(): Promise<boolean> {
  try {
    return (await getCurrentUser())?.role === "ADMIN";
  } catch (err) {
    if (err instanceof AppError) return false;
    throw err;
  }
}
