import { connection } from "next/server";
import { z } from "zod";
import { suggest } from "@/lib/data/search";
import { errorResponse } from "@/lib/errors";

const querySchema = z.object({ q: z.string().max(100) });

/**
 * The suggestions under the header search box, as you type. Public: the data is the public
 * search's (names and dates; a private record never shows). An operations route, not part of the
 * versioned API: the header box is its one caller. It reads at request time, never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    const { q } = querySchema.parse({ q: new URL(request.url).searchParams.get("q") ?? "" });
    return Response.json(await suggest(q), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
