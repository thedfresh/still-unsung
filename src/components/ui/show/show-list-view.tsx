import Link from "next/link";
import type { PublicShowList, ShowListMatch } from "@/lib/data/public/show-list-types";
import { listHref } from "@/lib/lists/address";
import { filterWords, SHOWS_LIST } from "@/lib/shows/show-list";
import type { ShowListQuery } from "@/lib/validation/show-list";
import { SearchField } from "@/components/ui/list/list-form";
import { Pager } from "@/components/ui/list/pager";
import { BUTTON, SMALL_LINK } from "@/components/ui/styles";
import { ShowCards } from "./show-card";

/**
 * The filters: a plain GET form, so every filter is part of the address and works with no
 * JavaScript. The band chips are check boxes: a plain click or tap adds a band (A2.2).
 */
export function ShowListForm({ query, list }: { query: ShowListQuery; list: PublicShowList }) {
  return (
    <form action="/shows" method="get" role="search" aria-label="Shows" className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-small font-semibold text-ink">Bands</legend>
        <div className="flex flex-wrap gap-2">
          <Link
            href={listHref(SHOWS_LIST, { ...query, band: [], page: 1 })}
            aria-current={query.band.length === 0 ? "true" : undefined}
            className={`inline-flex min-h-11 items-center rounded-control border px-3 ${query.band.length === 0 ? "border-ink bg-band-bg font-semibold text-ink" : "border-line text-gold-darker underline"}`}
          >
            All bands ({list.allBands})
          </Link>
          {list.chips.map((chip) => (
            <label
              key={chip.value}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-control border border-line px-3 text-ink has-[:checked]:border-ink has-[:checked]:bg-band-bg has-[:checked]:font-semibold"
            >
              <input type="checkbox" name="band" value={chip.value} defaultChecked={chip.chosen} className="size-5" />
              {chip.label} ({chip.count})
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <SearchField wide id="show-date" name="date" label="Date" hint="A year, month or date: 1978, 1978-05, 1978-05-13, or 1978--1980." value={query.date} />
        <SearchField wide id="show-place" name="place" label="Place" hint="A venue, town, state or country." value={query.place} />
        <SearchField wide id="show-who" name="who" label="Band or person" hint="A member or a guest." value={query.who} />
        <SearchField wide id="show-song" name="song" label="Song" hint="A title or another name of the song." value={query.song} />
      </div>
      {query.on && <input type="hidden" name="on" value={query.on} />}
      <label className="flex items-center gap-2 text-ink">
        <input type="checkbox" name="all" value="1" defaultChecked={query.all} className="size-5" />
        Also list the shows that do not count: canceled, spurious and studio dates.
      </label>
      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className={BUTTON}>
          Find shows
        </button>
        <Link href="/shows" className={SMALL_LINK}>
          Clear every filter
        </Link>
      </div>
    </form>
  );
}

const KIND_WORDS: Record<ShowListMatch["kind"], string> = { song: "Songs", place: "Places", band: "Bands", person: "People" };

const UNMATCHED_WORDS: Record<PublicShowList["unmatched"][number], string> = {
  song: "No song in the archive has that title or name.",
  place: "No place in the archive has that name.",
  who: "No band or person in the archive has that name.",
};

/** The records that the text filters found, each a link to its page. */
function Matches({ list }: { list: PublicShowList }) {
  const kinds = (Object.keys(KIND_WORDS) as ShowListMatch["kind"][]).filter((kind) => list.matches.some((m) => m.kind === kind));
  if (kinds.length === 0 && list.unmatched.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-small text-body">
      {kinds.map((kind) => (
        <p key={kind}>
          <span className="font-semibold text-ink">{KIND_WORDS[kind]} found: </span>
          {list.matches
            .filter((m) => m.kind === kind)
            .map((m, i) => (
              <span key={`${m.name}-${i}`}>
                {i > 0 && ", "}
                {m.href ? (
                  <Link href={m.href} className={SMALL_LINK}>
                    {m.name}
                  </Link>
                ) : (
                  m.name
                )}
              </span>
            ))}
        </p>
      ))}
      {list.unmatched.map((kind) => (
        <p key={kind} className="font-semibold text-ink">
          {UNMATCHED_WORDS[kind]}
        </p>
      ))}
    </div>
  );
}

/** The count line, the matches, the cards by year and the pages. */
export function ShowListView({ query, list }: { query: ShowListQuery; list: PublicShowList }) {
  const words = filterWords(query);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body" role="status">
        {list.total === 0 ? "No show matches." : `${list.total} ${list.total === 1 ? "show" : "shows"}`}
        {list.total > 0 && words.length > 0 && `: ${words.join(" · ")}`}
        {list.total > 0 && "."} The counts are provisional: some counting rules are still open.
      </p>
      <Matches list={list} />
      <ShowCards cards={list.cards} groupBy="year" />
      <Pager page={list.page} pages={list.pages} href={(page) => listHref(SHOWS_LIST, { ...query, page })} label="Pages of shows" />
    </div>
  );
}
