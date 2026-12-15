"use client";

import { CatalogueFrame, useCatalogueRead } from "@/components/admin/catalogue/catalogue-frame";
import { MarkPill, NameCell, YearCell } from "@/components/admin/catalogue/record-cells";
import { bandGroupChip } from "@/components/admin/index/index-address";
import type { FilterChip } from "@/components/admin/index/filter-chips";
import { ProgressCell, type GridColumn, type GridRow } from "@/components/admin/index/index-grid";
import { parseBandGroup } from "@/lib/band-group";
import type { ListPaneRow } from "@/lib/entity-lists";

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


/** The cells of one song's row, by column. */
function songCells(song: ListPaneRow, href: string): GridRow["cells"] {
  const facts = song.song;
  return {
    title: <NameCell href={href} name={song.name} tags={song.tags} />,
    shows: song.shows ?? 0,
    first: <YearCell year={facts?.first} />,
    last: <YearCell year={facts?.last} />,
    // "Groomed" in the words-sung teal, else "Not yet".
    lyrics: <MarkPill on={facts?.lyricsGroomed ?? false} yes="Groomed" no="Not yet" tint="bg-kind-words-tint text-kind-words" />,
    words: <ProgressCell done={facts?.words.done ?? 0} of={facts?.words.of ?? 0} label={`Words documented, ${song.name}`} />,
    sources: <span className="text-source">{facts?.citations ?? 0}</span>,
  };
}

/**
 * The song list (HSA-531), the Songs tab: the chips are the kind, "Played by <band>", "Words not
 * done" and "Lyrics not groomed"; then one grid of songs, A to Z.
 */
export function SongsIndex() {
  const read = useCatalogueRead("works");
  const { address } = read;
  const chosen = address.state.chips;
  const allWorks = chosen.works === "all";
  const chips: FilterChip[] = [
    {
      kind: "choice",
      key: "works",
      label: "Kind",
      value: allWorks ? "all" : "",
      options: [
        { value: "", label: "Hunter songs", href: address.withParam("works", null) },
        { value: "all", label: "All works", href: address.withParam("works", "all") },
      ],
    },
    bandGroupChip(address, parseBandGroup(chosen.group ?? "") ?? undefined, "Played by", "Played by any band", (name) => `Played by ${name}`),
    address.toggle("wordsNotDone", "Words not done", chosen.wordsNotDone === "1", WORDS_TINT),
    address.toggle("notGroomed", "Lyrics not groomed", chosen.notGroomed === "1", WORDS_TINT),
  ];
  const noun = (count: number) => (allWorks ? (count === 1 ? "work" : "works") : count === 1 ? "song" : "songs");
  return <CatalogueFrame kind="works" read={read} title="Songs" chips={chips} noun={noun} columns={SONG_COLUMNS} row={(song, href) => ({ cells: songCells(song, href) })} />;
}
