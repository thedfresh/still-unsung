import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatPreview } from "@/lib/changes/preview-format";
import { pendingPreviewUrl } from "@/lib/changes/preview-link";
import { actionSchema, buildActionEdits } from "@/lib/data/compound/actions";
import { previewChanges } from "@/lib/data/changes/preview";
import { AppError } from "@/lib/errors";
import type { CurrentUser } from "@/lib/roles";
import type { ToolResult } from "@/lib/mcp/server";

/**
 * The MCP tool for the compound actions (architecture 3.1): the server builds the edits, then the
 * same preview as for any edit. The merge is not offered: only the admin merges (item 40).
 */
export function registerActionTool(server: McpServer, user: CurrentUser, run: (work: () => Promise<string>) => Promise<ToolResult>): void {
  server.registerTool(
    "preview_action",
    {
      description: `Preview a compound action: the server builds every edit, so one action is one change and one undo reverses it. Nothing is saved. Show the preview to the user; apply it with apply_changes only after the user approves. Actions: "delete_with_parts" (type, id, rev: deletes the record with everything that hangs from it, such as a show with its sets, segments, lineup, bill, notes and citations; a record that other records only point at is refused and named); "move_segments" (segmentIds, setId, and before or after a segment that stays, or neither for the end of the set: moves segments inside one show; a move never changes a segue: each segment keeps its own segue mark, so change one with preview_changes if the new order needs it); "split_set" (setId, beforeSegmentId: a setbreak, the segment and those after it go to a new set); "join_sets" (setId: the segments go to the end of the set above and the set is deleted). There is no merge tool.`,
      inputSchema: {
        evidence: z.record(z.string(), z.unknown()).describe("Name the evidence once, as for preview_changes."),
        action: z.enum(["delete_with_parts", "move_segments", "split_set", "join_sets"]),
        type: z.string().max(60).optional(),
        id: z.number().int().positive().optional(),
        rev: z.number().int().positive().optional(),
        segmentIds: z.array(z.number().int().positive()).max(200).optional(),
        setId: z.number().int().positive().optional(),
        before: z.number().int().positive().optional(),
        after: z.number().int().positive().optional(),
        beforeSegmentId: z.number().int().positive().optional(),
      },
    },
    ({ evidence, ...input }) =>
      run(async () => {
        const parsed = actionSchema.safeParse(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
        if (!parsed.success) {
          throw new AppError("invalid_input", undefined, Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "action", [issue.message]])));
        }
        const edits = await buildActionEdits(parsed.data);
        const preview = await previewChanges(user, { evidence, edits, counted: 1 });
        return formatPreview(preview, pendingPreviewUrl(preview.changesetId));
      }),
  );
}
