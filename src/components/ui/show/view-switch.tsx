import { island } from "@/components/ui/island";
import { CuratorViewHint, CuratorViewTab, ViewTab } from "@/components/ui/show/curator-views";
import type { ShowView } from "@/lib/shows/show-views";
import { SHOW_VIEWS, SHOW_VIEWS_HINT } from "@/lib/shows/show-views";

const CuratorTab = island("curator-view-tab", CuratorViewTab);
const CuratorHint = island("curator-view-hint", CuratorViewHint);

/**
 * The tab row of the show page's views (round 3), at the foot of the band hero. The tabs are
 * plain words with no box; the current one has a band-coloured rule under it, on the hero's foot.
 * A hint line says what each view gives; on a phone it is hidden. Plain links: it works with no
 * JavaScript, and each view is a real page. The Sources tab and its hint are for a signed-in
 * curator only (HSA-419): the page holds neither until `CuratorViewTab` and `CuratorViewHint`
 * show them (islands on the plain public server, HSA-607).
 */
export function ViewSwitch({ slug, view }: { slug: string; view: ShowView }) {
  return (
    <nav aria-label="Show page views" className="mt-2 flex items-end gap-6">
      {SHOW_VIEWS.map((item) =>
        item.curatorOnly ? <CuratorTab key={item.view} slug={slug} view={item.view} current={view} /> : <ViewTab key={item.view} slug={slug} view={item.view} current={view} />,
      )}
      <p className="ml-auto hidden self-center pl-4 text-small text-body md:block">
        {SHOW_VIEWS_HINT}
        {SHOW_VIEWS.filter((item) => item.curatorOnly).map((item) => (
          <CuratorHint key={item.view} view={item.view} />
        ))}
      </p>
    </nav>
  );
}
