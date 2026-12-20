import Link from "next/link";
import type { PublicMention, PublicWrittenAbout } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { publicCertaintyWords } from "@/lib/data/wording";
import { island } from "@/components/ui/island";
import { SourcesViewLink } from "./sources-view-link";

const SourcesLink = island("sources-view-link", SourcesViewLink);
import { LINK } from "@/components/ui/styles";
import { SectionHeading } from "@/components/ui/section-heading";

/** "Written about in" (sources that point at the show) and "Mentioned in" (texts that link to it). */
export function WrittenAbout({ writtenAbout, mentionedIn }: { writtenAbout: PublicWrittenAbout[]; mentionedIn: PublicMention[] }) {
  if (writtenAbout.length === 0 && mentionedIn.length === 0) return null;
  return (
    <section aria-labelledby="written-about" className="flex flex-col gap-3">
      <SectionHeading id="written-about" look="band">
        Written about
      </SectionHeading>
      {writtenAbout.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink">Written about in</h3>
          <ul role="list" className="flex flex-col gap-1">
            {writtenAbout.map((item) => (
              <li key={item.id}>
                <cite>{item.title}</cite>
                <UncertainMark doubt={publicCertaintyWords(item.certainty)} /> {item.kind && <span className="text-small text-body">({item.kind})</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {mentionedIn.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink">Mentioned in</h3>
          <ul role="list" className="flex flex-col gap-1">
            {mentionedIn.map((item) => {
              const href = item.href ?? (item.showSlug ? publicHref("Show", item.showSlug) : null);
              return (
                <li key={item.key}>
                  {href ? (
                    <Link href={href} className={LINK}>
                      {item.href ? <>the page of {item.label}</> : <>the notes on the show of {item.label}</>}
                    </Link>
                  ) : (
                    <>the guide page {item.label}</>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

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
