import type { AppearanceRow, NameRow, CreditRow, SingerRow } from "@/lib/works/edit-types";
import { storedRow } from "@/lib/records/panel-rows";

/** The work editor's own rows, from what the database returns. Pure: no query here. */

/** The one list of names: shown first, then search only, then the private match spellings. */
export function nameRows(work: { otherNames: string[]; shownOtherNames: string[]; matchSpellings: string[] }): NameRow[] {
  const shown = work.otherNames.filter((name) => work.shownOtherNames.includes(name));
  const searchOnly = work.otherNames.filter((name) => !work.shownOtherNames.includes(name));
  return [
    ...shown.map((text) => ({ text, mark: "shown" as const })),
    ...searchOnly.map((text) => ({ text, mark: "search" as const })),
    ...work.matchSpellings.map((text) => ({ text, mark: "spelling" as const })),
  ];
}

export const creditRows = (rows: Array<{ id: number; rev: number; personId: number; person: { name: string }; roleId: number; versionId: number | null; passageId: number | null; kind: string; certainty: string }>): CreditRow[] =>
  rows.map((c) => ({ ...storedRow("credit", c), personId: c.personId, personLabel: c.person.name, roleId: c.roleId, versionId: c.versionId, passageId: c.passageId, kind: c.kind, certainty: c.certainty }));

export const appearanceRows = (rows: Array<{ id: number; rev: number; sourceId: number; source: { title: string; sourceKind: { name: string } | null }; versionId: number | null; place: string | null }>): AppearanceRow[] =>
  rows.map((r) => ({ ...storedRow("appearance", r), sourceId: r.sourceId, sourceLabel: r.source.title, sourceKind: r.source.sourceKind?.name ?? "", versionId: r.versionId, place: r.place ?? "" }));

export const singerRows = (rows: Array<{ id: number; rev: number; personId: number | null; person: { name: string } | null }>): SingerRow[] =>
  rows.map((s) => ({ ...storedRow("singer", s), personId: s.personId, personLabel: s.person?.name ?? "" }));
