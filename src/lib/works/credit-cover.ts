/**
 * What a credit covers (items 67, 123), as one select value and back. Pure: no database, no React.
 * The whole work is "work", a version is "version:<id>", a passage of this work is "passage:<id>".
 */

export interface CreditCover {
  versionId: number | null;
  passageId: number | null;
}

export function coverValue(row: CreditCover): string {
  if (row.versionId !== null) return `version:${row.versionId}`;
  if (row.passageId !== null) return `passage:${row.passageId}`;
  return "work";
}

export function coverPatch(value: string): CreditCover {
  const [kind, id] = value.split(":");
  if (kind === "version") return { versionId: Number(id), passageId: null };
  if (kind === "passage") return { versionId: null, passageId: Number(id) };
  return { versionId: null, passageId: null };
}

/**
 * The columns that name the subject, one shape per choice. A version credit names the version
 * only: the database needs exactly one of work or version. A passage credit names the work and
 * the passage; save rule 17 checks that the passage belongs to the work.
 */
export function coverColumns(workId: number, row: CreditCover): { workId: number | null; versionId: number | null; passageId: number | null } {
  if (row.versionId !== null) return { workId: null, versionId: row.versionId, passageId: null };
  return { workId, versionId: null, passageId: row.passageId };
}
