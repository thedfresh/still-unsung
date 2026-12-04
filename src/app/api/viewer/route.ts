import { connection } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { AppError, errorResponse } from "@/lib/errors";

/**
 * The role of whoever is looking at a public page, for its "Edit" link (`EditLink`). It always
 * answers 200, with `role: null` for a visitor who is not signed in. A 401 here would tell a
 * browser behind a password (staging's Basic Auth) that its password failed, and it would ask
 * again on the next page. Programs use `/api/v1/me`, which keeps its 401.
 */
export async function GET() {
  await connection();
  let role: string | null = null;
  try {
    role = (await getCurrentUser())?.role ?? null;
  } catch (err) {
    // A refusal (a bad token, too many tries) is still "not an admin" for this link.
    if (!(err instanceof AppError)) return errorResponse(err);
  }
  return Response.json({ role }, { headers: { "Cache-Control": "no-store" } });
}
