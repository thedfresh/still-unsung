import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { formatPreview } from "@/lib/changes/preview-format";
import { pendingPreviewUrl } from "@/lib/changes/preview-link";
import { isList, LIST_TABLES, readableTypes, writableTypes } from "@/lib/content-access";
import { applyChanges } from "@/lib/data/changes/apply";
import { previewChanges } from "@/lib/data/changes/preview";
import { previewUndo } from "@/lib/data/changes/undo";
import { getImportRules } from "@/lib/data/guide-pages";
import { findRecord, getRecord, reportSearch, searchRecords } from "@/lib/data/records";
import { changeLineText } from "@/lib/changes/line-text";
import { MAX_CHANGE_LINES, pendingChanges, recentChanges } from "@/lib/data/changes/recent";
import { MCP_INSTRUCTIONS } from "@/lib/import-rules";
import { toErrorBody } from "@/lib/errors";
import { registerActionTool } from "@/lib/mcp/action-tool";
import { formatApplyResult } from "@/lib/mcp/format";
import { registerLyricsTools } from "@/lib/mcp/lyrics-tools";
import type { CurrentUser } from "@/lib/roles";

export type ToolResult = { content: Array<{ type: "text"; text: string }>; isError?: boolean };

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
A delete removes one record; "withParts": true in a delete (beside "rev") also deletes everything that hangs from it, all the way down, and counts as one edit. The version check, the preview and the apply token work as for any edit. The changeset keeps the full deleted row. A record that still has attachments or links (citations, notes, references, external IDs, or children such as the segments of a set) is refused, and the message names what is still attached. Delete the attachments in the same call, or move them with an update, and then delete the record: deletes run after creates and updates in the call, and a delete waits for the deletes of records that point at it, so the order does not matter. A source, recording or person that is the evidence of a change cannot be deleted. A type with no "rev" takes a delete without "rev". There is no merge tool. For a record with parts, use delete with "withParts": true, or the preview_action tool. A field that points at a new record in the same call takes { "ref": "<that record's ref>" }.
A new Segment takes "before": <segment id or { "ref" }> or "after": the same, next to the segment it goes beside. "before" and "after" sit beside "fields" in the edit, never inside it. Example: { "op": "create", "type": "Segment", "after": 4152, "fields": { "workId": 1485 } }. The server makes the sort key and takes the set from that segment. Send "sortKey" and "setId" only for the first segment of an empty set.
An update of a Work, Person, Place or Band, or of a Source of the kind album, may send "slug" (its address): lowercase a-z, 0-9 and single dashes, not taken by another record and not an old address of another record. The old address keeps forwarding. A create never sends "slug": the save makes it from the name. A Source of any other kind has no page, so it has no slug: never make one for it. Cite it by its key, its web address or its Zotero key. A show's slug is never sent.
A place's main name is its title, its address and the name a new show gets. With no mark it is the place's latest name. To choose one, update the Place with "mainNameId": the ID of one of its own names (null to clear the mark). The address follows the main name, and the old address keeps forwarding. Each show keeps the name it has. A main name cannot be deleted: choose another main name first.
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
      description: `Check a list of edits and show what they would do. Nothing is saved. Before an import or grooming, call get_import_rules and follow the rules. Show the preview to the user; apply it only after the user approves. ${EDIT_HELP}`,
      inputSchema: {
        evidence: z
          .record(z.string(), z.unknown())
          .describe('Name the evidence once: { sourceId } or { recordingId } or { contributorId }, with an optional "place" (page, time on the tape); or { ownKnowledge: true }.'),
        edits: z.array(z.record(z.string(), z.unknown())).describe("The edits, in order."),
        isPublic: z.boolean().optional().describe("Whether the change is listed in the public list of recent changes. Leave out to use the default for the type of change."),
      },
    },
    ({ evidence, edits, isPublic }) =>
      run(async () => {
        const preview = await previewChanges(user, { evidence, edits, isPublic });
        return formatPreview(preview, pendingPreviewUrl(preview.changesetId));
      }),
  );

  server.registerTool(
    "apply_changes",
    {
      description: "Apply one preview by its token, after the user approved it. The token works once and expires after 30 minutes. Some servers refuse this call (the setting AGENT_SELF_APPLY is off): then the user applies the preview in the admin, in the pending changes, by its number. Give the user the preview's number and link.",
      inputSchema: {
        token: z.string().min(1).max(200),
        isPublic: z.boolean().optional().describe("Change whether the change is listed in recent changes, as the user chose."),
      },
    },
    ({ token, isPublic }) => run(async () => formatApplyResult(await applyChanges(user, token, isPublic))),
  );

  server.registerTool(
    "preview_undo",
    {
      description:
        "Preview the undo of one applied change (a changeset). Nothing is saved. Show the preview to the user; apply it with apply_changes only after the user approves. An undo reverses the whole change: edited records get their old values, created records are deleted and deleted records come back with the same ID. It is itself a change, so it can be undone. It is refused, with the later change named, when a later change touched any of the same records: undo the later change first. It is refused when a created record now has attachments or links.",
      inputSchema: { changesetId: z.number().int().positive().describe("The ID of the applied change to undo, as listed on the Changes page.") },
    },
    ({ changesetId }) =>
      run(async () => {
        const preview = await previewUndo(user, changesetId);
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
      description: `Read one record by ID or legacy ID, with its citations, notes and external IDs, and "whereThisCameFrom": the evidence of the changes that made and changed it, newest first. A show also comes with its sets in order and the segments of each set in order, with their sortKey. A show also comes with its bill (BillEntry), its lineup entries (LineupEntry, with their LineupInstrument rows), its mentions (Reference) and, on each set, the set's lineup entries and mentions, and on each segment its lineup entries, vocal entries (VocalEntry; scope null is the whole song), mentions, and its lyrics: "portion" (PortionEntry: the passages covered, in the order sung), "variants" (SegmentVariant: the variants it ticks; delete the tick to untick) and "renditions" (Rendition: a change in this row only, with its wording). A show also comes with "tapeWant" (ShowTapeWant: whether the "Tapes we're looking for" page lists it, "choice" AUTOMATIC, ALWAYS or NEVER, a private "reason" and a public Markdown "note"), or null when it has none; a show has at most one, so create one only when it is null, and delete it rather than store AUTOMATIC with no note. For a work's versions, passages and variants, use get_lyrics. Each has the id and rev an update or delete takes, with names next to the IDs. Private records and fields are included. Types: ${readableTypes().join(", ")}.`,
      inputSchema: { type: z.string(), id: z.number().int().positive().optional(), legacyId: z.string().max(200).optional() },
    },
    ({ type, id, legacyId }) => run(async () => JSON.stringify(await getRecord(type, { id, legacyId }), null, 1)),
  );

  registerLyricsTools(server, run);

  server.registerTool(
    "search_records",
    {
      description: "Find records of one type before you cite, edit or create one. The query matches names, titles, other names, external IDs (Live Music Archive, YouTube, Zotero) and old IDs such as events:584 (an old ID or key must match whole). For shows, also give a date (1978, 1978-05 or 1978-05-23) and a place name. Each hit says how it matched (matchedBy). The result says found: one, several or none. When it says several or none, STOP and ask the user which record they mean, or whether to create one. Never pick a hit yourself. Use get_record for detail. To find a show's bill entries, lineup entries, vocal entries or mentions, find the show and read it with get_record.",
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

  server.registerTool(
    "find_work",
    {
      description:
        "Find one work (a song, a poem, an instrumental) by its title, an other name or a match spelling, before you cite, edit or create it. The result says found: one, several or none. When it says several or none, STOP and ask the user which work they mean, or whether to create one. Never pick a hit yourself. A title that two works share shows the writers' last names, or \"traditional\". Use get_record for detail.",
      inputSchema: { query: z.string().min(1).max(200), limit: z.number().int().min(1).max(25).optional() },
    },
    ({ query, limit }) => run(async () => JSON.stringify(await findRecord("Work", query, limit), null, 1)),
  );

  server.registerTool(
    "find_source",
    {
      description:
        "Find one source (a book, an article, an album, a tape list) by its title, an other name, its short key (for example gallagher-list) or its Zotero key, before you cite or create it. A key must match whole; a title matches by part. The result says found: one, several or none. When it says several or none, STOP and ask the user which source they mean, or whether to create one. Never pick a hit yourself. Use get_record for detail.",
      inputSchema: { query: z.string().min(1).max(200), limit: z.number().int().min(1).max(25).optional() },
    },
    ({ query, limit }) => run(async () => JSON.stringify(await findRecord("Source", query, limit), null, 1)),
  );

  registerActionTool(server, user, run);

  server.registerTool(
    "list_changes",
    {
      description: `List changes, newest first, one line each, with the change ID that preview_undo takes. state "applied" (the default) lists the changes that were applied, and the ones that were undone. state "pending" lists the open previews: they wait for the user's yes, and the user may apply or discard them in the admin. At most ${MAX_CHANGE_LINES} lines.`,
      inputSchema: { state: z.enum(["applied", "pending"]).optional(), limit: z.number().int().min(1).max(MAX_CHANGE_LINES).optional() },
    },
    ({ state, limit }) =>
      run(async () => {
        const lines = state === "pending" ? await pendingChanges(limit) : await recentChanges(limit);
        return lines.length === 0 ? `No ${state ?? "applied"} changes.` : lines.map(changeLineText).join("\n");
      }),
  );

  return server;
}
