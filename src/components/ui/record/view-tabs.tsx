import { viewTabClass } from "@/components/ui/styles";
import { BAND_VIEW_LABELS, BAND_VIEWS, bandViewHref, type BandView } from "@/lib/bands/band-views";

/**
 * The two tabs at the foot of the tinted header of a band or place page (drawings `Comfort`,
 * `ShadyGrove`, `SanFrancisco`): "Shows" and "Full setlists", each a plain link to its own address.
 * `path` is the page's own address.
 */
export function ViewTabs({ path, view }: { path: string; view: BandView }) {
  return (
    <nav aria-label="Views of the page" className="mt-5 flex flex-wrap items-end gap-x-6">
      {BAND_VIEWS.map((one) => (
        <a key={one} href={bandViewHref(path, one)} aria-current={one === view ? "page" : undefined} className={viewTabClass(one === view)}>
          {BAND_VIEW_LABELS[one]}
        </a>
      ))}
    </nav>
  );
}
