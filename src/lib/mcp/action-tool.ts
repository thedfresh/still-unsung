import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatPreview } from "@/lib/changes/preview-format";
import { pendingPreviewUrl } from "@/lib/changes/preview-link";
import { actionSchema, buildActionEdits, buildPromotion } from "@/lib/data/compound/actions";
import { promotionPlanWords } from "@/lib/data/wording/promote";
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
      description: `Preview a compound action: the server builds every edit, so one action is one change and one undo reverses it. Nothing is saved. Show the preview to the user; apply it with apply_changes only after the user approves. Actions: "delete_with_parts" (type, id, rev: deletes the record with everything that hangs from it, such as a show with its sets, segments, lineup, bill, notes and citations; a record that other records only point at is refused and named); "move_segments" (segmentIds, setId, and before or after a segment that stays, or neither for the end of the set: moves segments inside one show; a move never changes a segue: each segment keeps its own segue mark, so change one with preview_changes if the new order needs it); "split_set" (setId, beforeSegmentId: a setbreak, the segment and those after it go to a new set); "join_sets" (setId: the segments go to the end of the set above and the set is deleted); "switch_place_name" (showIds, placeNameId: shows take another name of their own place; a show keeps its place, so the name must belong to the place the shows are at); "relabel_passages" (workId: the labels code proposes for the work's passages, from each passage's role and the order in which the version shown by default first sings it: "verse 1" to "verse n", "chorus" for a single chorus, else "chorus 1" to "chorus n", the same for refrain and bridge; a passage with no role or the role "other", or not placed in that version, keeps its label. Run it after a change of role or order, such as removing a verse. Rows point at the passage, so they keep it under its new label); "promote_variants" (variantIds, version: { name, displayName?, recordings?: [{ recordingId, place: "set n, row n" }], standard?: true }, words?, choices?: makes a new words version from variants of one version. It is filled from that version, with each variant's words at its passage, based on it, with words taken from his performances and cited by the recordings. Nothing else is copied, so it starts private. The standard version does not change unless standard is true, which makes the new version the standard; that moves no other row. A passage a variant leaves out gets no place. words maps a passage ID to its words in the new version: needed where two variants give one passage different words, and allowed for any passage. Rows that tick every variant and no other move to the new version and lose those ticks. Rows that tick only some, or all and another variant, are listed and stay unless choices maps the segment ID to { "move": true, "renditions": [{ "passageId", "description" }] }, with one rendition for each passage the plan names; a moved row loses every tick of the old version. "leave", or no choice, keeps the row. Call it first with no choices to read the plan. The variants stay on the old version. One promotion is one change and one undo, however many rows); "rendition_to_variant" (renditionId, and name for a new variant or existingVariantId for a variant of the row's words version that already exists; versionId only when the row names no words version: it becomes the row's words version too; description?: turns a rendition into a variant when the same word change recurs. A new variant takes the rendition's description, its passage with how it changed and its words, first known from and origin with how sure. If the rendition named which time of a repeated passage, the description gets "(the second time only)" added, because a variant changes the whole passage. The row ticks the variant, the rendition's citations, notes and mentions move to the variant, and the rendition is deleted. One change, and one undo brings the rendition back). There is no merge tool.`,
      inputSchema: {
        evidence: z.record(z.string(), z.unknown()).describe("Name the evidence once, as for preview_changes."),
        action: z.enum(["delete_with_parts", "move_segments", "split_set", "join_sets", "switch_place_name", "relabel_passages", "promote_variants", "rendition_to_variant"]),
        workId: z.number().int().positive().optional(),
        type: z.string().max(60).optional(),
        id: z.number().int().positive().optional(),
        rev: z.number().int().positive().optional(),
        segmentIds: z.array(z.number().int().positive()).max(200).optional(),
        setId: z.number().int().positive().optional(),
        before: z.number().int().positive().optional(),
        after: z.number().int().positive().optional(),
        beforeSegmentId: z.number().int().positive().optional(),
        showIds: z.array(z.number().int().positive()).max(500).optional().describe("switch_place_name: the shows to switch."),
        placeNameId: z.number().int().positive().optional().describe("switch_place_name: the name of the shows' place that they take."),
        variantIds: z.array(z.number().int().positive()).max(50).optional(),
        version: z.record(z.string(), z.unknown()).optional().describe("promote_variants: the new version's name, displayName, recordings and standard."),
        words: z.record(z.string(), z.string()).optional().describe("promote_variants: a passage's words, by passage ID."),
        choices: z.record(z.string(), z.unknown()).optional().describe('promote_variants: by segment ID, "leave" or { "move": true, "renditions": [...] }.'),
        reviewed: z.object({ full: z.array(z.number().int().positive()), partial: z.array(z.number().int().positive()) }).optional().describe("promote_variants: the full and partial segment IDs the plan showed; the apply is refused if the rows differ. Optional."),
        renditionId: z.number().int().positive().optional(),
        name: z.string().max(300).optional().describe("rendition_to_variant: the new variant's name."),
        versionId: z.number().int().positive().optional().describe("rendition_to_variant: the words version, when the row names none."),
        existingVariantId: z.number().int().positive().optional().describe("rendition_to_variant: use this variant instead of a new one."),
        description: z.string().max(2000).optional().describe("rendition_to_variant: the new variant's description, in place of the rendition's."),
      },
    },
    ({ evidence, ...input }) =>
      run(async () => {
        const parsed = actionSchema.safeParse(Object.fromEntries(Object.entries(input).filter(([, value]) => value !== undefined)));
        if (!parsed.success) {
          throw new AppError("invalid_input", undefined, Object.fromEntries(parsed.error.issues.map((issue) => [issue.path.join(".") || "action", [issue.message]])));
        }
        if (parsed.data.action === "promote_variants") {
          const input = parsed.data;
          const promotion = await buildPromotion(input);
          const preview = await previewChanges(user, { evidence, edits: promotion.edits, counted: 1 });
          const moving = new Set(Object.entries(input.choices ?? {}).filter(([, choice]) => choice !== "leave").map(([key]) => Number(key)));
          const plan = promotionPlanWords({
            ...promotion.plan,
            version: promotion.version,
            newName: input.version.name.trim(),
            standard: input.version.standard === true,
            variantIds: [...new Set(input.variantIds)],
            unused: promotion.unused,
            choiceOf: (segmentId) => (moving.has(segmentId) ? "move" : "leave"),
            rowLine: (segmentId) => promotion.rowLines.get(segmentId) ?? "",
            passage: (passageId) => promotion.passageLabels.get(passageId) ?? `passage ${passageId}`,
            variant: (variantId) => promotion.variantNames.get(variantId) ?? `variant ${variantId}`,
          });
          return [...plan, "", formatPreview(preview, pendingPreviewUrl(preview.changesetId))].join("\n");
        }
        const edits = await buildActionEdits(parsed.data);
        const preview = await previewChanges(user, { evidence, edits, counted: 1 });
        return formatPreview(preview, pendingPreviewUrl(preview.changesetId));
      }),
  );
}
