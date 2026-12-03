import type { Edit } from "@/lib/shows/edit-edits";
import { panelEdits, panelValues } from "@/lib/records/panel-edits";
import { changedFields, dateParts, orNull, type BuiltEdits } from "@/lib/records/edit-values";
import { instrumentEdits } from "@/lib/records/instrument-edits";
import type { BandDraft, MemberRow } from "./edit-types";

/**
 * The edits that turn the stored band (`base`) into the form's draft: one `update` of the band,
 * and a create, update or delete for each member (a lineup entry at band level) with its
 * instruments. The edits have the shape of the shared save (docs/CONVENTIONS.md, section 12).
 * Pure: no database, no React.
 */

function bandValues(draft: BandDraft, problems: string[]): Record<string, unknown> {
  const { fields } = draft;
  if (fields.name.trim() === "") problems.push("Enter the name.");
  return { name: fields.name.trim(), displayName: orNull(fields.displayName), isHunterBand: fields.isHunterBand, ...panelValues(fields) };
}

/** The columns of a member's lineup entry that the form edits. A message goes to `problems` for a member with no person. */
function memberValues(bandId: number, row: MemberRow, index: number, problems: string[]): Record<string, unknown> | null {
  if (row.personId === null) {
    problems.push("Every member needs a person.");
    return null;
  }
  return { bandId, personId: row.personId, ...dateParts(row.date, problems, `Dates of member ${index + 1}`), certainty: row.certainty, sings: row.sings };
}

/** A removed member goes with its instruments; a new member and its instruments save together. */
function memberEdits(bandId: number, base: BandDraft, draft: BandDraft, problems: string[]): Edit[] {
  const baseOf = new Map(base.members.map((row) => [row.key, row]));
  const edits: Edit[] = [];
  draft.members.forEach((row, index) => {
    const old = baseOf.get(row.key);
    if (row.id === null) {
      if (row.removed) return;
      const fields = memberValues(bandId, row, index, problems);
      if (!fields) return;
      edits.push({ op: "create", type: "LineupEntry", ref: row.key, fields });
      edits.push(...instrumentEdits("LineupInstrument", "lineupEntryId", { ref: row.key }, [], row.instruments));
    } else if (old && row.removed) {
      edits.push(...instrumentEdits("LineupInstrument", "lineupEntryId", row.id, old.instruments, []));
      edits.push({ op: "delete", type: "LineupEntry", id: row.id, rev: old.rev });
    } else if (old) {
      const fields = changedFields(memberValues(bandId, row, index, problems) ?? {}, memberValues(bandId, old, index, []) ?? {});
      if (Object.keys(fields).length > 0) edits.push({ op: "update", type: "LineupEntry", id: row.id, rev: old.rev, fields });
      edits.push(...instrumentEdits("LineupInstrument", "lineupEntryId", row.id, old.instruments, row.instruments));
    }
  });
  return edits;
}

/** Every edit of one save. */
export function buildBandEdits(bandId: number, rev: number, base: BandDraft, draft: BandDraft): BuiltEdits {
  const problems: string[] = [];
  const fields = changedFields(bandValues(draft, problems), bandValues(base, []));
  const band: Edit[] = Object.keys(fields).length === 0 ? [] : [{ op: "update", type: "Band", id: bandId, rev, fields }];
  const edits = [...band, ...memberEdits(bandId, base, draft, problems), ...panelEdits(bandId, base, draft, problems)];
  return { edits, problems: [...new Set(problems)] };
}
