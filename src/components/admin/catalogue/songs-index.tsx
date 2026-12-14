"use client";

import Link from "next/link";
import { useListRead } from "@/components/admin/use-list-read";
import { SearchForm } from "@/components/admin/search-form";
import { Pager } from "@/components/admin/list-controls";
import { IndexRead, IndexTags, IndexTop, NoMatchLine, PUBLIC_OPTIONS, useScrollToRow } from "@/components/admin/index/index-parts";
import { IndexGrid, ProgressCell, ROW_ABOVE_CLASS, ROW_LINK_CLASS, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { bandGroupChip, useIndexAddress } from "@/components/admin/index/index-address";
import { FilterChips, type FilterChip } from "@/components/admin/index/filter-chips";
import { ENTITY_CONFIGS, entityListParamsSchema, SORT_LABEL, sortsOf, type EntitySort, type ListPaneData, type ListPaneRow } from "@/lib/entity-lists";
import { parseId } from "@/lib/ids";

const INDEX = "/admin/works";
const CONFIG = ENTITY_CONFIGS.works;

/** The chips' params, which the search form sends again as they are. */
const KEPT_CHIPS = ["works", "group", "wordsNotDone", "notGroomed"] as const;

/** The columns of the song list (HSA-531): one template for the header and every row. */
export const SONG_COLUMNS: readonly GridColumn[] = [
  { key: "title", label: "Title", width: "minmax(0px, 1fr)" },
  { key: "shows", label: "Shows", width: "64px", numeric: true },
  { key: "first", label: "First", width: "56px", numeric: true },
  { key: "last", label: "Last", width: "56px", numeric: true },
  { key: "lyrics", label: "Lyrics", width: "88px" },
  { key: "words", label: "Words sung, documented", width: "170px" },
  { key: "sources", label: "Sources", width: "72px", numeric: true },
];

/** The tint of each filter in force: the words-sung teal. */
const WORDS_TINT = "border-kind-words bg-kind-words-tint text-kind-words";

/** The order, as the line above the grid says it. */
const ORDER_WORDS: Record<EntitySort, string> = { name: "A to Z", "name-desc": "Z to A", recent: "recently changed", shows: "most shows" };

/** The Lyrics pill: "Groomed" in the words-sung teal, else "Not yet" in the muted ink. */
function LyricsPill({ groomed }: { groomed: boolean }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${groomed ? "bg-kind-words-tint text-kind-words" : "bg-index-head text-ground-muted"}`}>
      {groomed ? "Groomed" : "Not yet"}
    </span>
  );
}

const yearCell = (year: number | null | undefined) => <span className="text-ground-muted">{year ?? "—"}</span>;

/** The cells of one song's row, by column. */
function songCells(song: ListPaneRow, href: string): GridRow["cells"] {
  const facts = song.song;
  return {
    title: (
      // The title takes the room it needs; the tags take at most 40% and shrink, so no tag leaves the cell.
      <span className="flex min-w-0 items-center gap-2">
        <Link href={href} data-part="title" className={`${ROW_LINK_CLASS} min-w-0 truncate`}>
          {song.name}
        </Link>
        {song.tags.length > 0 ? (
          <span className={`${ROW_ABOVE_CLASS} flex min-w-0 max-w-[40%] overflow-hidden`}>
            <IndexTags tags={song.tags} fit />
          </span>
        ) : null}
      </span>
    ),
    shows: song.shows ?? 0,
    first: yearCell(facts?.first),
    last: yearCell(facts?.last),
    lyrics: <LyricsPill groomed={facts?.lyricsGroomed ?? false} />,
    words: <ProgressCell done={facts?.words.done ?? 0} of={facts?.words.of ?? 0} label={`Words documented, ${song.name}`} />,
    sources: <span className="text-source">{facts?.citations ?? 0}</span>,
  };
}

/**
 * The song list (HSA-531), the Songs tab, at the full width: the title with the filter chips (the
 * kind, "Played by <band>", "Words not done", "Lyrics not groomed") and the count; the deleted
 * line, "+ New song" and the search form; then one grid of songs, A to Z, and the pager. Every
 * choice, the page and the row last opened (`at`) are in the address, so "Back to Songs" on a song
 * opens the list as it was. It reads its page from `/api/admin/list`, like the other catalogue lists.
 */
export function SongsIndex() {
  const address = useIndexAddress(INDEX);
  const query = entityListParamsSchema.parse(Object.fromEntries(address.params));
  const read = address.readParams;
  read.set("kind", "works");
  const deleted = parseId(address.params.get("deleted") ?? "");
  if (deleted !== null) read.set("deleted", String(deleted));
  const { data, failed } = useListRead<ListPaneData>(`/api/admin/list?${read}`);
  useScrollToRow(address.at, data !== null);

  const allWorks = query.works === "all";
  const chips: FilterChip[] = [
    {
      kind: "choice",
      key: "works",
      label: "Kind",
      value: query.works ?? "",
      options: [
        { value: "", label: "Hunter songs", href: address.withParam("works", null) },
        { value: "all", label: "All works", href: address.withParam("works", "all") },
      ],
    },
    bandGroupChip(address, query.group, "Played by", "Played by any band", (name) => `Played by ${name}`),
    address.toggle("wordsNotDone", "Words not done", query.wordsNotDone === "1", WORDS_TINT),
    address.toggle("notGroomed", "Lyrics not groomed", query.notGroomed === "1", WORDS_TINT),
  ];
  const noun = (count: number) => (allWorks ? (count === 1 ? "work" : "works") : count === 1 ? "song" : "songs");
  const summary = data === null ? "" : `${data.total} ${noun(data.total)} · ${ORDER_WORDS[query.sort]}${data.pageCount > 1 ? ` · page ${data.page} of ${data.pageCount}` : ""}`;

  return (
    // The page draws no card around the list (the grid is the card), so the list is its own scroll.
    <div className="flex min-h-0 flex-1 flex-col gap-3 px-5 pt-4 pb-5 split:overflow-y-auto">
      <FilterChips title="Songs" chips={chips} summary={summary} />
      <IndexTop deleted={data?.deleted} newHref={`${INDEX}?new=1`} newLabel={`+ New ${CONFIG.newWord}`}>
        <SearchForm
          action={INDEX}
          label={CONFIG.searchLabel}
          q={query.q}
          sort={query.sort}
          defaultSort="name"
          sortOptions={sortsOf("works").map((value) => ({ value, label: SORT_LABEL[value] }))}
          hidden={address.kept(KEPT_CHIPS)}
          choices={[{ name: "notPublic", label: "Public", value: query.notPublic ?? "", options: PUBLIC_OPTIONS }]}
        />
      </IndexTop>
      <IndexRead data={data} failed={failed}>
        {(list) => (
          <>
            {list.rows.length === 0 ? (
              <NoMatchLine base={INDEX} q={query.q} singular={CONFIG.newWord} newWord={CONFIG.newWord} />
            ) : (
              <IndexGrid label="Songs" columns={SONG_COLUMNS} current={address.at} rows={list.rows.map((song) => ({ id: song.id, cells: songCells(song, address.rowHref(song.id)) }))} />
            )}
            <Pager page={list.page} pageCount={list.pageCount} href={address.pageHref} />
          </>
        )}
      </IndexRead>
    </div>
  );
}
