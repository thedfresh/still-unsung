import { connection } from "next/server";
import { requireUser } from "@/lib/current-user";
import { readShowListPane } from "@/lib/data/shows/list-pane";
import { errorResponse } from "@/lib/errors";
import { showListParamsSchema, showsFilterOf } from "@/lib/validation/shows";

/**
 * One page of the show list for the admin list pane (HSA-439). A GET, so the browser can cancel a
 * read that a newer search has replaced. ADMIN only; the role check comes before the input is
 * read. Never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    const user = await requireUser(["ADMIN"]);
    const query = showListParamsSchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const data = await readShowListPane(
      {
        q: query.q,
        sort: query.sort,
        page: query.page,
        deleted: query.deleted,
        filter: showsFilterOf(query),
      },
      user.id,
    );
    return Response.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
