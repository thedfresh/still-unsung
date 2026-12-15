"use client";

import { CatalogueFrame, useCatalogueRead, type CatalogueRead } from "@/components/admin/catalogue/catalogue-frame";
import { NameCell, PageTextPill, TextCell, YearCell } from "@/components/admin/catalogue/record-cells";
import type { FilterChip } from "@/components/admin/index/filter-chips";
import { FACTS_TINT } from "@/components/admin/index/index-parts";
import type { GridColumn, GridRow } from "@/components/admin/index/index-grid";
import { kindChoiceFromAddress, type EntityKind, type ListPaneRow } from "@/lib/entity-lists";
import { PERSON_ROLE_PLURALS, PERSON_ROLES } from "@/lib/people/roles";

/** The kinds on this index; the works have the song list (`SongsIndex`). */
export type RecordKind = Exclude<EntityKind, "works">;

const NAME: GridColumn = { key: "name", label: "Name", width: "minmax(0px, 1fr)" };
const SHOWS: GridColumn = { key: "shows", label: "Shows", width: "64px", numeric: true };
const FIRST: GridColumn = { key: "first", label: "First", width: "56px", numeric: true };
const LAST: GridColumn = { key: "last", label: "Last", width: "56px", numeric: true };
const PAGE_TEXT: GridColumn = { key: "pageText", label: "Page text", width: "88px" };

/** The columns of each list (HSA-532): one template for the header and every row. The last is the work left. */
export const RECORD_COLUMNS: Record<RecordKind, readonly GridColumn[]> = {
  people: [NAME, { key: "roles", label: "Roles", width: "200px" }, SHOWS, FIRST, LAST, PAGE_TEXT],
  bands: [NAME, SHOWS, FIRST, LAST, { key: "members", label: "Members", width: "80px", numeric: true }, PAGE_TEXT],
  places: [
    { ...NAME, width: "minmax(0px, 3fr)" },
    { key: "inside", label: "Inside", width: "minmax(0px, 2fr)" },
    { key: "kind", label: "Kind", width: "110px" },
    SHOWS,
    PAGE_TEXT,
  ],
  sources: [
    NAME,
    { key: "kind", label: "Kind", width: "130px" },
    { key: "creators", label: "Creators", width: "200px" },
    { key: "year", label: "Year", width: "56px", numeric: true },
    { key: "citations", label: "Facts cited", width: "96px", numeric: true },
  ],
};

/** The cells of one row of each list, by column, past the name. */
const CELLS: Record<RecordKind, (row: ListPaneRow) => GridRow["cells"]> = {
  people: (row) => ({
    roles: <TextCell text={(row.facts?.roles ?? []).join(", ")} />,
    shows: row.shows ?? 0,
    first: <YearCell year={row.facts?.first} />,
    last: <YearCell year={row.facts?.last} />,
    pageText: <PageTextPill written={row.facts?.pageText ?? false} />,
  }),
  bands: (row) => ({
    shows: row.shows ?? 0,
    first: <YearCell year={row.facts?.first} />,
    last: <YearCell year={row.facts?.last} />,
    members: row.facts?.members ?? 0,
    pageText: <PageTextPill written={row.facts?.pageText ?? false} />,
  }),
  places: (row) => ({
    inside: <TextCell text={(row.facts?.inside ?? []).join(", ")} muted />,
    kind: <TextCell text={row.facts?.kind ?? ""} />,
    shows: row.shows ?? 0,
    pageText: <PageTextPill written={row.facts?.pageText ?? false} />,
  }),
  sources: (row) => ({
    kind: <TextCell text={row.facts?.kind ?? ""} />,
    creators: <TextCell text={(row.facts?.creators ?? []).join("; ")} />,
    year: <YearCell year={row.facts?.year} />,
    citations: <span className="text-source">{row.facts?.citations ?? 0}</span>,
  }),
};

/** The tints of a filter in force: page text in the notes tint, citations in the sources blue, a role or kind in the facts sand. */
const NOTES_TINT = "border-kind-notes bg-kind-notes-tint text-kind-notes";
const SOURCES_TINT = "border-kind-sources bg-kind-sources-tint text-kind-sources";

/**
 * The kind chip of the places and sources lists, from the choices the list read gives. Places: a
 * raised choice, venues by default. Sources: a dashed choice, every kind by default. A kind other
 * than the default is in force: its tint, with ✕ back to the default. While the first read runs,
 * the kind in the address shows at once (`kindChoiceFromAddress`); the default shows nothing.
 */
function kindChip(kind: "places" | "sources", { address, data }: CatalogueRead): FilterChip[] {
  const asked = address.state.chips.type ?? "";
  const choices = data?.types ?? kindChoiceFromAddress(kind, asked);
  if (!choices) return [];
  const types = { ...choices, value: asked || choices.defaultValue };
  const href = (value: string) => address.withParam("type", value === types.defaultValue ? null : value);
  const options = types.options.map((option) => ({ ...option, href: href(option.value) }));
  const chip: FilterChip = { kind: "choice", key: "type", label: "Kind", value: types.value, options, dashed: kind === "sources" };
  return [types.value === types.defaultValue ? chip : { ...chip, tint: FACTS_TINT, clearHref: href(types.defaultValue) }];
}

/** The chips of each list (HSA-532). */
function chipsOf(kind: RecordKind, read: CatalogueRead): FilterChip[] {
  const { address } = read;
  const chips = address.state.chips;
  const noPageText = address.toggle("noPageText", "No page text", chips.noPageText === "1", NOTES_TINT);
  if (kind === "people") {
    const roles = PERSON_ROLES.map((role) => ({ value: role, label: PERSON_ROLE_PLURALS[role], href: address.withParam("role", role) }));
    const clear = address.withParam("role", null);
    const role: FilterChip = { kind: "choice", key: "role", label: "Role", value: chips.role ?? "", options: [{ value: "", label: "Any role", href: clear }, ...roles], tint: FACTS_TINT, clearHref: clear, dashed: true };
    return [role, noPageText];
  }
  if (kind === "bands") return [noPageText];
  if (kind === "places") return [...kindChip(kind, read), noPageText];
  return [...kindChip(kind, read), address.toggle("notCited", "Not cited yet", chips.notCited === "1", SOURCES_TINT)];
}

/** The noun of each list's count: "1 person", "3 people". */
const NOUNS: Record<RecordKind, [string, string]> = { people: ["person", "people"], bands: ["band", "bands"], places: ["place", "places"], sources: ["source", "sources"] };

const TITLES: Record<RecordKind, string> = { people: "People", bands: "Bands", places: "Places", sources: "Sources" };

/**
 * The people, bands, places and sources lists (HSA-532) on the index grid, like the song list: the
 * chips, then one grid of records with the work left in its last column. A band row has its
 * colour dot, and the band's tint when it is the row last opened.
 */
export function EntityIndex({ kind }: { kind: RecordKind }) {
  const read = useCatalogueRead(kind);
  const noun = (count: number) => NOUNS[kind][count === 1 ? 0 : 1];
  const row = (record: ListPaneRow, href: string) => ({
    theme: record.theme,
    cells: { name: <NameCell href={href} name={record.name} tags={record.tags} dot={kind === "bands"} />, ...CELLS[kind](record) },
  });
  return <CatalogueFrame kind={kind} read={read} title={TITLES[kind]} chips={chipsOf(kind, read)} noun={noun} columns={RECORD_COLUMNS[kind]} row={row} />;
}
