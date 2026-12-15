"use client";

import { useMemo } from "react";
import { FilterChips, type FilterChip } from "@/components/admin/index/filter-chips";
import { changedChip, publicChip, useIndexAddress, useShownRows, type IndexAddress } from "@/components/admin/index/index-address";
import { GridScroll, IndexGrid, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { GridSearch, IndexRead, IndexTop, NoMatchLine, useScrollToRow } from "@/components/admin/index/index-parts";
import { useListRead } from "@/components/admin/use-list-read";
import { shownCountText } from "@/lib/data/wording/lists";
import { entityGrid } from "@/lib/entity-grid";
import { ENTITY_CONFIGS, type EntityKind, type ListPaneData, type ListPaneRow } from "@/lib/entity-lists";
import type { GridSpec } from "@/lib/lists/grid";
import { parseId } from "@/lib/ids";

/** A catalogue list's address and grid state, its rows as the list read gives them (null while they load), and the rows in view. */
export interface CatalogueRead {
  index: string;
  address: IndexAddress;
  spec: GridSpec<ListPaneRow>;
  data: ListPaneData | null;
  failed: boolean;
  /** The rows the search and the chips keep, in the sort; null while the list loads. */
  shown: ListPaneRow[] | null;
}

/** The grid of each kind, with the kind chip's default as the address leaves it out (venues, every source kind). */
const GRIDS = Object.fromEntries(Object.keys(ENTITY_CONFIGS).map((kind) => [kind, entityGrid(kind as EntityKind)])) as Record<EntityKind, GridSpec<ListPaneRow>>;

/**
 * The address and the list read of a catalogue list (HSA-531, HSA-532, HSA-548). It reads every
 * record once from `/api/admin/list`; the search, the chips and the column headings filter and sort
 * the grid in the browser. Every chip, the search, the sort and the row last opened (`at`) are in
 * the address.
 */
export function useCatalogueRead(kind: EntityKind): CatalogueRead {
  const index = `/admin/${kind}`;
  const address = useIndexAddress(index, GRIDS[kind]);
  const read = new URLSearchParams({ kind });
  const deleted = parseId(address.params.get("deleted") ?? "");
  if (deleted !== null) read.set("deleted", String(deleted));
  const { data, failed } = useListRead<ListPaneData>(`/api/admin/list?${read}`);
  // The kind chip's default comes with the list (venues, or every place when no kind is "venue").
  const fallback = data?.types?.defaultValue;
  const spec = useMemo(() => (fallback === undefined ? GRIDS[kind] : entityGrid(kind, fallback)), [kind, fallback]);
  const shown = useShownRows(data?.rows ?? null, address.state, spec);
  useScrollToRow(address.at, shown !== null);
  return { index, address, spec, data, failed, shown };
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
 * A catalogue list at the full width (HSA-531, HSA-532, HSA-548): the title with the filter chips
 * and the count; the deleted line, "+ New" and the search box; then one grid of every record that
 * the search and the chips keep. Each column heading sorts the grid. "Back to <list>" on a record
 * opens the list as it was.
 */
export function CatalogueFrame({ kind, read, title, chips, noun, columns, row }: FrameProps) {
  const { index, address, spec, data, failed, shown } = read;
  const config = ENTITY_CONFIGS[kind];
  const { state } = address;
  const summary = data === null || shown === null ? "" : shownCountText(shown.length, data.rows.length, noun(1), noun(2));
  const allChips = [...chips, publicChip(address), changedChip(address, index, spec, state.sort === "changed")];
  const keys = spec.sorts.map((sort) => sort.key);
  return (
    // The page draws no card around the list (the grid is the card). At 900 px and wider the page
    // stays still and the grid scrolls in its card (`GridScroll`).
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5 split:overflow-hidden">
      <FilterChips title={title} chips={allChips} summary={summary} navigate={address.navigate} />
      <IndexTop deleted={data?.deleted} newHref={`${index}?new=1`} newLabel={`+ New ${config.newWord}`}>
        <GridSearch label={config.searchLabel} value={state.q} onChange={(q) => address.update({ q })} />
      </IndexTop>
      <IndexRead data={shown} failed={failed}>
        {(rows) =>
          rows.length === 0 ? (
            <NoMatchLine base={index} q={state.q.trim()} singular={config.newWord} newWord={config.newWord} />
          ) : (
            <GridScroll>
              <IndexGrid
                label={title}
                columns={columns}
                current={address.at}
                sort={{ key: state.sort, dir: state.dir, keys, onSort: address.sortBy }}
                rows={rows.map((record) => ({ id: record.id, ...row(record, address.rowHref(record.id)) }))}
              />
            </GridScroll>
          )
        }
      </IndexRead>
    </div>
  );
}
