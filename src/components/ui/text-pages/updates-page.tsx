import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { showRowCells } from "@/components/ui/show/show-rows";
import { PAGE_TITLE, SMALL_HEADING } from "@/components/ui/styles";
import { bandThemeClass } from "@/lib/band-theme";
import { readRecentUpdates, type UpdatedShow, type UpdateGroup } from "@/lib/data/public/recent-updates";
import { UPDATE_KIND_WORDS, UPDATES_DESCRIPTION, UPDATES_COUNTED_HEADING, UPDATES_FEED_LINK, UPDATES_FEED_NOTE, UPDATES_FILTER_WORDS, UPDATES_INTRO, UPDATES_TITLE, updatesChangeCount, updatesNoneWords, updatesRangeWords, updatesShowCount } from "@/lib/data/wording/updates";
import { FEED_PATH, pageMetadata } from "@/lib/seo/page-metadata";
import { SITE_NAME } from "@/lib/site-config";
import { UPDATE_KINDS, UPDATE_RANGES, isDefaultView, updatesHref, type UpdatesView } from "@/lib/updates/updates-view";

// Recent updates (HSA-655), as one module that both servers draw: the Next.js route
// (`src/app/(public)/updates/page.tsx`) and the plain public server (`text-routes.tsx`).

/** The page's metadata. Only the view the page opens on is indexed; a filtered view is followed but not indexed. */
export async function updatesMetadata(view: UpdatesView): Promise<Metadata> {
  return pageMetadata({ title: `${UPDATES_TITLE} – ${SITE_NAME}`, description: UPDATES_DESCRIPTION, path: updatesHref(view), index: isDefaultView(view) });
}

/** A choice of a filter: a plain link to its view. The chosen one is bold and says so to a screen reader. */
const CHOICE = "inline-flex min-h-8 items-center rounded-pill border px-3 text-small";

function choice(key: string, label: string, to: UpdatesView, chosen: boolean): ReactNode {
  return (
    <li key={key} className="flex">
      <Link href={updatesHref(to)} prefetch={false} aria-current={chosen ? "page" : undefined} className={`${CHOICE} ${chosen ? "border-band-bar bg-sand font-semibold text-ink" : "border-line bg-paper text-gold-darker underline"}`}>
        {label}
      </Link>
    </li>
  );
}

/** The two filters, contents and period, as rows of links: they work with a keyboard and with no script, and the address keeps both. */
function Filters({ view }: { view: UpdatesView }) {
  return (
    <nav aria-label="Filters" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1.5">
        <p id="updates-contents" className={SMALL_HEADING}>
          {UPDATES_FILTER_WORDS.contents}
        </p>
        <ul aria-labelledby="updates-contents" className="flex flex-wrap gap-2">
          {choice("all", UPDATES_FILTER_WORDS.all, { ...view, kind: "all" }, view.kind === "all")}
          {UPDATE_KINDS.map((kind) => choice(kind, UPDATE_KIND_WORDS[kind], { ...view, kind }, view.kind === kind))}
        </ul>
      </div>
      <div className="flex flex-col gap-1.5">
        <p id="updates-range" className={SMALL_HEADING}>
          {UPDATES_FILTER_WORDS.range}
        </p>
        <ul aria-labelledby="updates-range" className="flex flex-wrap gap-2">
          {UPDATE_RANGES.map((days) => choice(String(days), updatesRangeWords(days), { ...view, days }, view.days === days))}
        </ul>
      </div>
    </nav>
  );
}

/** One show of a listed type: the date (the link to the show), the place, the band, then the lines of its changes. A plain function (conventions, section 8). */
function showEntry(entry: UpdatedShow): ReactNode {
  return (
    <li key={entry.row.id} className={`${entry.row.theme} show-row`}>
      {showRowCells(entry.row)}
      {entry.lines.map((line) => (
        <p key={line} className="col-span-full text-small text-body">
          {line}
        </p>
      ))}
    </li>
  );
}

/** A listed type: its heading with its count, then its shows. */
function ListedGroup({ group }: { group: UpdateGroup }) {
  const id = `updates-${group.kind.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="flex flex-wrap items-baseline gap-x-3 font-display text-section font-semibold text-ink">
        {UPDATE_KIND_WORDS[group.kind]}
        <span className="font-sans text-small font-normal text-muted">{updatesShowCount(group.count)}</span>
      </h2>
      <ol className="flex flex-col rounded-card border border-line bg-paper">{group.shows.map(showEntry)}</ol>
    </section>
  );
}

/** The counted types: one list of each type and its number of changes. */
function CountedGroups({ groups }: { groups: readonly UpdateGroup[] }) {
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="updates-counted" className="flex flex-col gap-2">
      <h2 id="updates-counted" className="font-display text-section font-semibold text-ink">
        {UPDATES_COUNTED_HEADING}
      </h2>
      <ul className="flex flex-col rounded-card border border-line bg-paper">
        {groups.map((group) => (
          <li key={group.kind} className="flex items-baseline justify-between gap-3 border-b border-line px-3 py-2 last:border-b-0">
            <span className="text-ink">{UPDATE_KIND_WORDS[group.kind]}</span>
            <span className="text-small text-body tabular-nums">{updatesChangeCount(group.count)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The list of the view: the listed types, then the counted types; a period with no changes says so. */
async function UpdatesList({ of }: { of: UpdatesView | Promise<UpdatesView> }) {
  await connection(); // The page reads at request time: the build has no database.
  const view = await of;
  const { groups } = await readRecentUpdates(view);
  return (
    <>
      <Filters view={view} />
      {groups.length === 0 && <p className="text-body">{updatesNoneWords(view.kind === "all" ? null : view.kind, view.days)}</p>}
      {groups.filter((group) => group.listed).map((group) => (
        <ListedGroup key={group.kind} group={group} />
      ))}
      <CountedGroups groups={groups.filter((group) => !group.listed)} />
    </>
  );
}

/**
 * Recent updates: the title, the filters, and the changes of the view by type, newest first.
 * Next.js gives the view as a promise of its query, read inside the Suspense.
 */
export function UpdatesArticle({ view }: { view: UpdatesView | Promise<UpdatesView> }) {
  return (
    <article className={`${bandThemeClass({ slug: "robert-hunter" })} mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 sm:px-6`}>
      <h1 className={PAGE_TITLE}>{UPDATES_TITLE}</h1>
      <p className="text-body">{UPDATES_INTRO}</p>
      <p className="text-body">
        <a href={FEED_PATH} className="text-gold-darker underline">
          {UPDATES_FEED_LINK}
        </a>
        {UPDATES_FEED_NOTE}
      </p>
      <Suspense fallback={<p>Loading…</p>}>
        <UpdatesList of={view} />
      </Suspense>
    </article>
  );
}
