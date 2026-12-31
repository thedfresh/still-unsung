import { connection } from "next/server";
import { z } from "zod";
import { showPickOptions } from "@/lib/data/public/show-list-picks";
import { errorResponse } from "@/lib/errors";
import { paramsOf } from "@/lib/lists/query";
import { PICK_KEYS } from "@/lib/shows/link-filters";
import { parseShowListQuery } from "@/lib/validation/show-list";

const keySchema = z.enum(PICK_KEYS);

/**
 * The names of one picker of the show list (HSA-679), with their counts: `pick` is `who`, `place`
 * or `song`, and the rest of the query is the list's address, its browser filters too
 * (`pickOptionsHref`). Public: only public records with a page, and counts of listed shows. An
 * operations route, not part of the versioned API: the show list's pickers are its one caller. The
 * plain public server hands it to Next.js, as every address it does not draw. Never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    const params = new URL(request.url).searchParams;
    const key = keySchema.parse(params.get("pick"));
    const query = parseShowListQuery(paramsOf([...params].filter(([name]) => name !== "pick")));
    return Response.json(await showPickOptions(key, query), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
