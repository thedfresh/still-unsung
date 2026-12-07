import Link from "next/link";
import { CuratorOnly } from "@/components/ui/curator-only";
import type { ShowView } from "@/lib/shows/show-views";
import { SHOW_VIEWS, SHOW_VIEWS_HINT, showViewHint, showViewHref } from "@/lib/shows/show-views";

/**
 * The tab row of the show page's views (round 3), at the foot of the band hero. The current tab
 * is white, like the page under it, with a band-coloured rule on top. A hint line says what each
 * view gives; on a phone it is hidden and the tabs fill the width. Plain links: it works with no
 * JavaScript, and each view is a real page. The Sources tab and its hint are for a signed-in
 * curator only (HSA-419): the page holds neither until `CuratorOnly` shows them.
 */
export function ViewSwitch({ slug, view }: { slug: string; view: ShowView }) {
  const tab = (item: (typeof SHOW_VIEWS)[number]) => (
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
  );
  return (
    <nav aria-label="Show page views" className="mt-2 flex items-end">
      {SHOW_VIEWS.map((item) => (item.curatorOnly ? <CuratorOnly key={item.view}>{tab(item)}</CuratorOnly> : tab(item)))}
      <p className="ml-auto hidden self-center pl-4 text-small text-body md:block">
        {SHOW_VIEWS_HINT}
        {SHOW_VIEWS.filter((item) => item.curatorOnly).map((item) => (
          <CuratorOnly key={item.view}>{` · ${showViewHint(item)}`}</CuratorOnly>
        ))}
      </p>
    </nav>
  );
}
