import { island } from "@/components/ui/island";
import { SourcesViewLink } from "./sources-view-link";

const SourcesLink = island("sources-view-link", SourcesViewLink);

/**
 * The one sources line, worked out from the citations, with a link to the Sources view. Without
 * `slug` (the Sources and credits card, which has its own link) the line ends with the kinds.
 */
export function SourcesLine({ labels, slug }: { labels: string[]; slug?: string }) {
  if (labels.length === 0) return null;
  return (
    <p className={`text-small text-body ${slug ? "border-t border-line pt-3" : ""}`.trim()}>
      <span className="font-semibold">Sources:</span> {labels.join(" · ")}
      {slug && <SourcesLink slug={slug} kind="inline" />}
    </p>
  );
}
