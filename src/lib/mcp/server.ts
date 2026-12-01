import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatPreview } from "@/lib/changes/preview-format";
import { pendingPreviewUrl } from "@/lib/changes/preview-link";
import { isList, LIST_TABLES, readableTypes, writableTypes } from "@/lib/content-access";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo } from "@/lib/data/changes/undo";
import { getImportRules } from "@/lib/data/guide-pages";
import { getRecord, reportSearch, searchRecords } from "@/lib/data/records";
import { MCP_INSTRUCTIONS } from "@/lib/import-rules";
import { toErrorBody } from "@/lib/errors";
import { formatApplyResult } from "@/lib/mcp/format";
import { MAX_EDITS } from "@/lib/validation/content";
import type { CurrentUser } from "@/lib/roles";

type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };

const text = (value: string): ToolResult => ({ content: [{ type: "text", text: value }] });

/** Run a tool and turn any error into the one error shape, as text. Details never leak. */
async function run(work: () => Promise<string>): Promise<ToolResult> {
  try {
    return text(await work());
  } catch (err) {
    const { body } = toErrorBody(err);
    return { content: [{ type: "text", text: JSON.stringify(body, null, 1) }], isError: true };
  }
}

const EDIT_HELP = `Each edit is { op: "create", type, ref?, fields }, { op: "update", type, id, rev, fields } or { op: "delete", type, id, rev }.
Give "rev" as you read it.
A delete removes one record. The version check, the preview and the apply token work as for any edit. The changeset keeps the full deleted row. A record that still has attachments or links (citations, notes, references, external IDs, or children such as the segments of a set) is refused, and the message names what is still attached. Delete the attachments in the same call, or move them with an update, and then delete the record: deletes run after creates and updates in the call, and a delete waits for the deletes of records that point at it, so the order does not matter. A source, recording or person that is the evidence of a change cannot be deleted. A type with no "rev" takes a delete without "rev". There is no merge tool. A field that points at a new record in the same call takes { "ref": "<that record's ref>" }.
A new Segment takes "before": <segment id or { "ref" }> or "after": the same, next to the segment it goes beside. "before" and "after" sit beside "fields" in the edit, never inside it. Example: { "op": "create", "type": "Segment", "after": 4152, "fields": { "workId": 1485 } }. The server makes the sort key and takes the set from that segment. Send "sortKey" and "setId" only for the first segment of an empty set.
Writable types: ${writableTypes().filter((type) => !isList(type)).join(", ")}.
Editable lists (${LIST_TABLES.join(", ")}): you may only create a value, with op "create". A new value can be used by a ref in the same call (a new SubjectKind, then a Subject with that kind). Update and delete of a list value are refused: ask the user to change list values in the admin.`;

/**
 * The app's MCP server. It serves one signed-in agent user (the caller checks the token and the
 * role first). Each tool acts for that user: the only write path for agents (data-model item 16).
 */
export function createContentMcpServer(user: CurrentUser): McpServer {
  const server = new McpServer({ name: "still-unsung", version: "0.1.0" }, { instructions: MCP_INSTRUCTIONS });

  server.registerTool(
    "preview_changes",
    {
      description: `Check a list of edits and show what they would do. Nothing is saved. Up to ${MAX_EDITS} edits per call. Before an import or grooming, call get_import_rules and follow the rules. Show the preview to the user; apply it only after the user approves. ${EDIT_HELP}`,
      inputSchema: {
        evidence: z
          .record(z.string(), z.unknown())
          .describe('Name the evidence once: { sourceId } or { recordingId } or { contributorId }, with an optional "place" (page, time on the tape); or { ownKnowledge: true }.'),
        edits: z.array(z.record(z.string(), z.unknown())).max(MAX_EDITS * 2).describe("The edits, in order."),
        isPublic: z.boolean().optional().describe("Whether the change is listed in the public list of recent changes. Leave out to use the default for the type of change."),
      },
    },
    ({ evidence, edits, isPublic }) =>
      run(async () => {
        const preview = await previewChanges(user.id, { evidence, edits, isPublic });
        return formatPreview(preview, pendingPreviewUrl(preview.changesetId));
      }),
  );

  server.registerTool(
    "apply_changes",
    {
      description: "Apply one preview by its token, after the user approved it. The token works once and expires after 30 minutes.",
      inputSchema: {
        token: z.string().min(1).max(200),
        isPublic: z.boolean().optional().describe("Change whether the change is listed in recent changes, as the user chose."),
      },
    },
    ({ token, isPublic }) => run(async () => formatApplyResult(await applyChanges(user.id, token, isPublic))),
  );

  server.registerTool(
    "undo",
    {
      description:
        "Preview the undo of one applied change (a changeset). Nothing is saved. Show the preview to the user; apply it with apply_changes only after the user approves. An undo reverses the whole change: edited records get their old values, created records are deleted and deleted records come back with the same ID. It is itself a change, so it can be undone. It is refused, with the later change named, when a later change touched any of the same records: undo the later change first. It is refused when a created record now has attachments or links.",
      inputSchema: { changesetId: z.number().int().positive().describe("The ID of the applied change to undo, as listed on the Changes page.") },
    },
    ({ changesetId }) =>
      run(async () => {
        const preview = await previewUndo(user.id, changesetId);
        return formatPreview(preview, pendingPreviewUrl(preview.changesetId));
      }),
  );

  server.registerTool(
    "get_import_rules",
    {
      description:
        "Read the import rules: how to split speakers, what gets a reference, which words are public. Call it before any import or grooming and follow it. Returns the rules as markdown and their rev. To change the rules, update the guide page with the slug agent-import-rules through preview_changes, as the user asks.",
      inputSchema: {},
    },
    () =>
      run(async () => {
        const rules = await getImportRules();
        return `Import rules (rev ${rules.rev}):\n\n${rules.body}`;
      }),
  );

  server.registerTool(
    "get_record",
    {
      description: `Read one record by ID or legacy ID, with its citations, notes and external IDs, and "whereThisCameFrom": the evidence of the changes that made and changed it, newest first. A show also comes with its sets in order and the segments of each set in order, with their sortKey. Private fields are included. Types: ${readableTypes().join(", ")}.`,
      inputSchema: { type: z.string(), id: z.number().int().positive().optional(), legacyId: z.string().max(200).optional() },
    },
    ({ type, id, legacyId }) => run(async () => JSON.stringify(await getRecord(type, { id, legacyId }), null, 1)),
  );

  server.registerTool(
    "search_records",
    {
      description: "Find records of one type before you cite, edit or create one. The query matches names, titles, other names, external IDs (Live Music Archive, YouTube, Zotero) and old IDs such as events:584 (an old ID or key must match whole). For shows, also give a date (1978, 1978-05 or 1978-05-23) and a place name. Each hit says how it matched (matchedBy). The result says found: one, several or none. When it says several or none, STOP and ask the user which record they mean, or whether to create one. Never pick a hit yourself. Use get_record for detail.",
      inputSchema: {
        type: z.string(),
        query: z.string().max(200).optional(),
        date: z.string().max(10).optional(),
        place: z.string().max(200).optional(),
        limit: z.number().int().min(1).max(25).optional(),
      },
    },
    (input) => run(async () => JSON.stringify(reportSearch(await searchRecords(input)), null, 1)),
  );

  return server;
}
