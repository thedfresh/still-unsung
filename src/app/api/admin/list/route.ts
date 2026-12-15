import { connection } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/current-user";
import { readListPane } from "@/lib/data/list-pane";
import { errorResponse } from "@/lib/errors";
import { ENTITY_KINDS } from "@/lib/entity-lists";
import { idSchema } from "@/lib/ids";

const querySchema = z.object({
  kind: z.enum(ENTITY_KINDS),
  deleted: idSchema.nullable().catch(null),
});

/**
 * Every record of a catalogue list for the admin list pane (HSA-435, HSA-548): the browser filters and sorts them. A GET, so the browser can cancel
 * a read that a newer search or row pick has replaced, and a read never waits in the queue of
 * Server Actions behind a save. ADMIN only; the role check comes before the input is read. Never cached.
 */
export async function GET(request: Request): Promise<Response> {
  await connection();
  try {
    await requireUser(["ADMIN"]);
    const params = new URL(request.url).searchParams;
    const query = querySchema.parse(Object.fromEntries(params));
    return Response.json(await readListPane({ kind: query.kind, deleted: query.deleted }), { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return errorResponse(err);
  }
}
