import { connection } from "next/server";
import { requireUser } from "@/lib/current-user";
import { readShowListPane } from "@/lib/data/shows/list-pane";
import { errorResponse } from "@/lib/errors";
import { showListParamsSchema, showsServerFilterOf } from "@/lib/validation/shows";

/**
 * Every show of the Shows index (HSA-439, HSA-548): the browser filters and sorts them. A GET, so the browser can cancel a
 * read that a newer search has replaced. ADMIN only; the role check comes before the input is
 * read. Never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    const user = await requireUser(["ADMIN"]);
    const query = showListParamsSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const data = await readShowListPane({ deleted: query.deleted, filter: showsServerFilterOf(query) }, user.id);
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
