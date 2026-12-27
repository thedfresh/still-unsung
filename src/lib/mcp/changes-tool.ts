import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { changeLineText, MAX_SHOWS_ON_LINE, pageNoteText } from "@/lib/changes/line-text";
import { changeDetails, changeLinePage, MAX_CHANGE_LINES, MAX_DETAIL_CHANGES, MAX_DETAIL_CHARS, pendingChanges } from "@/lib/data/changes/recent";
import { utcDayRange } from "@/lib/dates/utc-day";
import type { ToolResult } from "@/lib/mcp/server";

/**
 * The MCP tool that reads the change log: the lines of a range of days, the open previews, or
 * the detail of a few changes. It only reads. The tool adds no rule: the data functions decide.
 */
export function registerChangesTool(server: McpServer, run: (work: () => Promise<string>) => Promise<ToolResult>): void {
  server.registerTool(
    "list_changes",
    {
      description: `List changes, newest first, one line each, with the change ID that preview_undo takes. Each line of an applied change says whether it is listed in recent changes, and names the shows it touched (the first ${MAX_SHOWS_ON_LINE}, then a count).
state "applied" (the default) lists the changes that were applied, and the ones that were undone, by the admin and by agents. "from" and "to" (YYYY-MM-DD, whole days in UTC, both included) keep only the changes applied in that range. "limit" lines for each call (20 when not given, at most ${MAX_CHANGE_LINES}): when there are more, the last line gives the number of pages, and "page" reads the next ones.
state "pending" lists the open previews: they wait for the user's yes, and the user may apply or discard them in the admin. It takes "limit" only.
"ids" gives the detail of up to ${MAX_DETAIL_CHANGES} applied changes and no list: each change's line, then its readout, the text the admin Changes page shows (every record changed, with its values before and after). One call gives at most ${MAX_DETAIL_CHARS} characters of readout, shared by the changes named; a longer readout is cut at the end of a line, with a note. A preview that was not applied and an unknown ID each get one line that says so. With "ids", the other inputs are not read.`,
      inputSchema: {
        state: z.enum(["applied", "pending"]).optional(),
        limit: z.number().int().min(1).max(MAX_CHANGE_LINES).optional(),
        page: z.number().int().min(1).optional(),
        from: z.string().max(10).optional(),
        to: z.string().max(10).optional(),
        ids: z.array(z.number().int().positive()).min(1).max(MAX_DETAIL_CHANGES).optional(),
      },
    },
    ({ state, limit, page, from, to, ids }) =>
      run(async () => {
        if (ids) return (await changeDetails(ids)).join("\n\n");
        if (state === "pending") {
          const pending = await pendingChanges(limit);
          return pending.length === 0 ? "No pending changes." : pending.map(changeLineText).join("\n");
        }
        const found = await changeLinePage({ limit, page, range: utcDayRange(from, to) });
        if (found.lines.length === 0) return "No applied changes.";
        const lines = found.lines.map(changeLineText);
        return (found.pages > 1 ? [...lines, pageNoteText(found.page, found.pages, found.total)] : lines).join("\n");
      }),
  );
}
