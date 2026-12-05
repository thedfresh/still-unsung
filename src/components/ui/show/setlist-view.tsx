import Link from "next/link";
import { runs } from "@/lib/data/setlist";
import { lineupText, type SetlistItem, type ShowSetlist } from "@/lib/shows/setlist";
import type { ShowView } from "@/lib/shows/show-views";
import { SHOW_VIEWS, SHOW_VIEWS_HINT, showViewHref } from "@/lib/shows/show-views";
import { SongTitle } from "./song-title";

/**
 * The tab row of the show page's views (round 3), at the foot of the band hero. The current tab
 * is white, like the page under it, with a band-coloured rule on top. A hint line says what each
 * view gives; on a phone it is hidden and the tabs fill the width. Plain links: it works with no
 * JavaScript, and each view is a real page.
 */
export function ViewSwitch({ slug, view }: { slug: string; view: ShowView }) {
  return (
    <nav aria-label="Show page views" className="mt-2 flex items-end">
      {SHOW_VIEWS.map((item) => (
        <Link
          key={item.view}
          href={showViewHref(slug, item.view)}
          aria-current={item.view === view ? "page" : undefined}
          scroll={false}
          className={`flex-1 rounded-t-card px-2 py-3 text-center font-semibold sm:flex-none sm:px-4.5 ${
            item.view === view ? "bg-paper text-ink shadow-[inset_0_3px_0_var(--band-bar)]" : "text-body hover:bg-paper-tint hover:text-ink"
          }`}
        >
          {item.label}
        </Link>
      ))}
      <p className="ml-auto hidden self-center pl-4 text-small text-body md:block">{SHOW_VIEWS_HINT}</p>
    </nav>
  );
}

/** What follows an item: a segue mark, or a comma, or nothing after the last item. */
function Separator({ joins, last }: { joins: boolean; last: boolean }) {
  if (last) return null;
  return joins ? (
    <>
      {" "}
      <span aria-hidden="true">&gt;</span>
      <span className="sr-only"> runs into </span>{" "}
    </>
  ) : (
    <>, </>
  );
}

function Markers({ item }: { item: SetlistItem }) {
  return item.footnotes.map((n) => (
    <sup key={n} className="text-label">
      <a href={`#footnote-${n}`} className="inline-block min-w-6 px-0.5 text-center text-gold-darker underline">
        <span className="sr-only">Note </span>
        {n}
      </a>
    </sup>
  ));
}

function Item({ item, last }: { item: SetlistItem; last: boolean }) {
  if (item.kind === "talk") {
    return (
      <span>
        <a href={`#talk-${item.talkNumber}`} className="rounded-pill bg-surface px-2 py-0.5 text-small text-body underline">
          {item.title}
          <span className="sr-only">: stage talk, read what was said</span>
        </a>
        <Separator joins={item.joinsNext} last={last} />
      </span>
    );
  }
  // The id lets a song page link to the show at that song (HSA-252).
  return (
    <span id={`segment-${item.id}`}>
      <SongTitle title={item.title} href={item.href} />
      {item.aside && <span className="text-small text-body"> ({item.aside})</span>}
      <Markers item={item} />
      <Separator joins={item.joinsNext} last={last} />
    </span>
  );
}

/** One run of joined rows, drawn as one piece (the setlist module's `runs`). A comma follows the run. */
function Run({ run, lastRun }: { run: SetlistItem[]; lastRun: boolean }) {
  return (
    <li className="inline" data-run={run.length > 1 ? "joined" : undefined}>
      {run.map((item, i) => (
        <Item key={item.id} item={item} last={i === run.length - 1 && lastRun} />
      ))}
    </li>
  );
}

/**
 * The sets of a show, each as one compact block: its label, then the songs as one running line.
 * No song numbers (HSA-325). The notes of a set are in the Notes section. Plain server HTML.
 */
export function SetlistView({ setlist }: { setlist: ShowSetlist }) {
  if (setlist.sets.length === 0) return <p className="text-body italic">No setlist is known.</p>;
  return (
    <div className="flex flex-col gap-4">
      {setlist.sets.map((set) => (
        <section key={set.id} aria-labelledby={`set-${set.id}`}>
          <h3 id={`set-${set.id}`} className="mb-1 font-semibold text-ink">
            {set.label || "Set"}
            {set.band && <span className="ml-2 text-small font-normal text-body">({set.band})</span>}
          </h3>
          {set.lineup.length > 0 && <p className="mb-1 text-small text-body">Lineup for this set: {set.lineup.map(lineupText).join("; ")}</p>}
          {set.incomplete && <p className="mb-1 text-small italic text-body">{set.incomplete}</p>}
          {set.items.length > 0 ? (
            <ol role="list" className="leading-8">
              {runs(set.items).map((run, i, all) => (
                <Run key={run[0].id} run={run} lastRun={i === all.length - 1} />
              ))}
            </ol>
          ) : (
            <p className="text-body italic">No songs are known for this set.</p>
          )}
        </section>
      ))}
    </div>
  );
}
