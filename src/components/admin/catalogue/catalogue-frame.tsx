"use client";

import { FilterChips, type FilterChip } from "@/components/admin/index/filter-chips";
import { useIndexAddress, type IndexAddress } from "@/components/admin/index/index-address";
import { IndexGrid, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { IndexRead, IndexTop, NoMatchLine, PUBLIC_OPTIONS, useScrollToRow } from "@/components/admin/index/index-parts";
import { Pager } from "@/components/admin/list-controls";
import { SearchForm } from "@/components/admin/search-form";
import { useListRead } from "@/components/admin/use-list-read";
import { ENTITY_CONFIGS, entityListParamsSchema, SORT_LABEL, sortsOf, type EntityKind, type EntityListParams, type EntitySort, type ListPaneData, type ListPaneRow } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";

/** The order, as the line above the grid says it. */
const ORDER_WORDS: Record<EntitySort, string> = { name: "A to Z", "name-desc": "Z to A", recent: "recently changed", shows: "most shows" };

/** The params of every chip of a catalogue list: the search form sends again those that are set. */
const CHIP_PARAMS = ["works", "group", "wordsNotDone", "notGroomed", "role", "noPageText", "notCited", "type"] as const;

/** A catalogue list's address, parsed, and its page as the list read gives it (null while it loads). */
export interface CatalogueRead {
  index: string;
  address: IndexAddress;
  query: EntityListParams;
  data: ListPaneData | null;
  failed: boolean;
}

/**
 * The address and the list read of a catalogue list (HSA-531, HSA-532). Every chip, the page and the
 * row last opened (`at`) are in the address. It reads its page from `/api/admin/list`, a GET that a
 * newer read cancels; the old rows stay in view while the new ones load.
 */
export function useCatalogueRead(kind: EntityKind): CatalogueRead {
  const index = `/admin/${kind}`;
  const address = useIndexAddress(index);
  const query = entityListParamsSchema.parse(Object.fromEntries(address.params));
  const read = address.readParams;
  read.set("kind", kind);
  const deleted = parseId(address.params.get("deleted") ?? "");
  if (deleted !== null) read.set("deleted", String(deleted));
  const { data, failed } = useListRead<ListPaneData>(`/api/admin/list?${read}`);
  useScrollToRow(address.at, data !== null);
  return { index, address, query, data, failed };
}

interface FrameProps {
  kind: EntityKind;
  read: CatalogueRead;
  /** The h1 and the grid's name: "Songs". */
  title: string;
  chips: readonly FilterChip[];
  /** The count's noun: "song" or "songs". */
  noun: (count: number) => string;
  columns: readonly GridColumn[];
  /** The row of one record: its cells by column and its band theme. */
  row: (record: ListPaneRow, href: string) => Omit<GridRow, "id">;
}

/**
 * A catalogue list at the full width (HSA-531, HSA-532): the title with the filter chips and the
 * count; the deleted line, "+ New" and the search form; then one grid of records and the pager. "Back
 * to <list>" on a record opens the list as it was.
 */
export function CatalogueFrame({ kind, read, title, chips, noun, columns, row }: FrameProps) {
  const { index, address, query, data, failed } = read;
  const config = ENTITY_CONFIGS[kind];
  const summary = data === null ? "" : `${data.total} ${noun(data.total)} · ${ORDER_WORDS[query.sort]}${data.pageCount > 1 ? ` · page ${data.page} of ${data.pageCount}` : ""}`;
  return (
    // The page draws no card around the list (the grid is the card), so the list is its own scroll.
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5 split:overflow-y-auto">
      <FilterChips title={title} chips={chips} summary={summary} />
      <IndexTop deleted={data?.deleted} newHref={`${index}?new=1`} newLabel={`+ New ${config.newWord}`}>
        <SearchForm
          action={index}
          label={config.searchLabel}
          q={query.q}
          sort={query.sort}
          defaultSort="name"
          sortOptions={sortsOf(kind).map((value) => ({ value, label: SORT_LABEL[value] }))}
          hidden={address.kept(CHIP_PARAMS)}
          choices={[{ name: "notPublic", label: "Public", value: query.notPublic ?? "", options: PUBLIC_OPTIONS }]}
        />
      </IndexTop>
      <IndexRead data={data} failed={failed}>
        {(list) => (
          <>
            {list.rows.length === 0 ? (
              <NoMatchLine base={index} q={query.q} singular={config.newWord} newWord={config.newWord} />
            ) : (
              <IndexGrid label={title} columns={columns} current={address.at} rows={list.rows.map((record) => ({ id: record.id, ...row(record, address.rowHref(record.id)) }))} />
            )}
            <Pager page={list.page} pageCount={list.pageCount} href={address.pageHref} />
          </>
        )}
      </IndexRead>
    </div>
  );
}
