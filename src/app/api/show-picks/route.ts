import { connection } from "next/server";
import { z } from "zod";
import { showPickOptions } from "@/lib/data/public/show-list-picks";
import { errorResponse } from "@/lib/errors";
import { paramsOf } from "@/lib/lists/query";
import { parseFixedRecord, PICK_KEYS, PICK_RECORD_KEY } from "@/lib/shows/link-filters";
import { parseShowListQuery } from "@/lib/validation/show-list";

const keySchema = z.enum(PICK_KEYS);

/** The record of the page that asks ("place:testville"); none from the show list. Any other text is an error. */
const recordSchema = z
  .string()
  .nullable()
  .transform((text, ctx) => {
    const record = text === null ? null : parseFixedRecord(text);
    if (text !== null && record === null) ctx.addIssue({ code: "custom", message: "Not a record" });
    return record;
  });

/**
 * The names of one picker of the show list (HSA-679), with their counts: `pick` is `who`, `place`
 * or `song`, and the rest of the query is the list's address, its browser filters too
 * (`pickOptionsHref`). `record` is the record of a record page's filter row (HSA-676): only its
 * shows count. Public: only public records with a page, and counts of listed shows. An
 * operations route, not part of the versioned API: the filter row's pickers are its one caller. The
 * plain public server hands it to Next.js, as every address it does not draw. Never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    const params = new URL(request.url).searchParams;
    const key = keySchema.parse(params.get("pick"));
    const record = recordSchema.parse(params.get(PICK_RECORD_KEY));
    const query = parseShowListQuery(paramsOf([...params].filter(([name]) => name !== "pick" && name !== PICK_RECORD_KEY)));
    return Response.json(await showPickOptions(key, query, undefined, record), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
