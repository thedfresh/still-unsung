import contentModel from "@/lib/content-model.json";
import type { ContentModel, FieldInfo } from "@/lib/content-model-types";

/**
 * Which fields are never public (HSA-269, data-model item 47). The schema marks them with a doc
 * comment `PRIVATE`; `npm run db:content-model` copies the mark into `content-model.json`, and this
 * file reads it. The readout's "(private)" label, the agent's refused fields and the public read
 * layer's check all come from here, so a new mark in the schema reaches all three.
 */
const MODEL = contentModel as unknown as ContentModel;

function marked(mark: keyof Pick<FieldInfo, "private" | "agentReadOnly">): Readonly<Record<string, readonly string[]>> {
  const out: Record<string, string[]> = {};
  for (const [type, info] of Object.entries(MODEL.models)) {
    const fields = Object.entries(info.fields).filter(([, field]) => field[mark] === true).map(([name]) => name);
    if (fields.length > 0) out[type] = fields;
  }
  return out;
}

/** The fields the schema marks `PRIVATE`, per type. */
export const PRIVATE_FIELDS = marked("private");

/** The fields the schema marks `AGENT-READ-ONLY`, per type: the agent's tools never set them. */
export const AGENT_READ_ONLY_FIELDS = marked("agentReadOnly");

/** True for a field the schema marks `PRIVATE`. */
export function isPrivateField(type: string, field: string): boolean {
  return PRIVATE_FIELDS[type]?.includes(field) ?? false;
}

/**
 * Private text that a public read may select only behind a flag, in its `where` (item 88): the
 * field, and the flag that allows it. `src/lib/data/public/show-details-queries.ts` is the one
 * reader; a test checks that no other public read selects a private field.
 */
export const FLAG_GATED_FIELDS: Readonly<Record<string, string>> = {
  "Segment.wordsAsHeard": "Segment.wordsPublic",
  "Rendition.wording": "Segment.wordsPublic",
  "VersionPassage.wording": "Version.wordingPublic",
};
