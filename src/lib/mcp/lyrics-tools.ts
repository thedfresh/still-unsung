import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { getLyricsData, readLyricUses } from "@/lib/data/lyrics/read";
import { LYRIC_USE_TYPES } from "@/lib/data/lyrics/uses";
import { AppError } from "@/lib/errors";
import type { ToolResult } from "@/lib/mcp/server";

/**
 * The MCP lyric reads (HSA-368): `get_lyrics`, a work's whole lyric state, and `lyric_uses`, the
 * rows that use one lyric record. Both read through the lyrics read module and add no rule.
 */
export function registerLyricsTools(server: McpServer, run: (work: () => Promise<string>) => Promise<ToolResult>): void {
  server.registerTool(
    "get_lyrics",
    {
      description:
        'Read a work\'s whole lyric state in one call, before any lyric grooming. It gives the work with displayVersionId (the standard version) and lyricsGroomed (the curator\'s mark that the lyrics are done: set it only when the user says so); its versions with every field, where the words are taken from (wordsFrom, wordsSource, wordsPlace: the page), citationCounts by aspect, basedOn, the places in order (passage, wording, startsStanza) and the variants (their passages, and usedAt: the rows that tick each, by show date, with the tick\'s id and rev; "used at no show" when none); its passages with "used" counts (places, variants, rows, renditions, singers, credits); and the renditions of its rows, by show date. Every record has the id and rev an update or delete takes. Private wording is included.',
      inputSchema: { workId: z.number().int().positive() },
    },
    ({ workId }) =>
      run(async () => {
        const data = await getLyricsData(workId);
        if (!data) throw new AppError("not_found");
        return JSON.stringify(data, null, 1);
      }),
  );

  server.registerTool(
    "lyric_uses",
    {
      description:
        "List the setlist rows that use one lyric record, by show date: a Passage (through a passage covered, a rendition, a singer's scope or a motif's appearance), a Variant (the rows that tick it), a Version (the rows that take their words or tune from it) or a Rendition (its own row). Each row has its show date, band, set and row, and \"through\": the records that link it. Read it before you delete, move or renumber a lyric record.",
      inputSchema: { type: z.enum(LYRIC_USE_TYPES), id: z.number().int().positive() },
    },
    ({ type, id }) => run(async () => JSON.stringify(await readLyricUses(type, id), null, 1)),
  );
}
