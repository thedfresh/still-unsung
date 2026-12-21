import { z } from "zod";

/**
 * The editors that keep a draft on the server. `lyrics` is a work's lyric page
 * (HSA-369), keyed by the work's ID: apart from the work editor's own draft. `guide` is a guide
 * page (HSA-629), keyed by the page's ID.
 */
export const DRAFT_KINDS = ["show", "work", "person", "band", "place", "source", "lyrics", "guide"] as const;
export type DraftKind = (typeof DRAFT_KINDS)[number];

/** The largest draft the server keeps, in characters of JSON. A long show's draft is far smaller. */
export const MAX_DRAFT_LENGTH = 2_000_000;

/**
 * Which draft: the editor and the record. The key is the record's ID, or a temporary key such as
 * `new-1` for a record not yet made.
 */
export const draftRefSchema = z.object({
  kind: z.enum(DRAFT_KINDS),
  key: z.string().regex(/^(\d{1,12}|new-[A-Za-z0-9-]{1,40})$/, "Not a record key."),
});
export type DraftRef = z.output<typeof draftRefSchema>;

/** The key of a stored record's draft. */
export const recordDraftKey = (id: number): string => String(id);
