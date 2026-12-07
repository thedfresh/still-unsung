import Link from "next/link";
import type { PublicMention, PublicWrittenAbout } from "@/lib/data/public/show-types";
import { publicHref } from "@/lib/record-links";
import { certaintyWords } from "@/lib/data/wording";
import { LICENSE_TEXT, LICENSE_URL, SITE_NAME } from "@/lib/site-config";
import { CuratorOnly } from "@/components/ui/curator-only";
import { HEADING, LINK } from "@/components/ui/styles";


/** "Written about in" (sources that point at the show) and "Mentioned in" (texts that link to it). */
export function WrittenAbout({ writtenAbout, mentionedIn }: { writtenAbout: PublicWrittenAbout[]; mentionedIn: PublicMention[] }) {
  if (writtenAbout.length === 0 && mentionedIn.length === 0) return null;
  return (
    <section aria-labelledby="written-about" className="flex flex-col gap-3">
      <h2 id="written-about" className={HEADING}>
        Written about
      </h2>
      {writtenAbout.length > 0 && (
        <div>
          <h3 className="font-semibold text-ink">Written about in</h3>
          <ul role="list" className="flex flex-col gap-1">
            {writtenAbout.map((item) => (
              <li key={item.id}>
                <cite>{item.title}</cite> <span className="text-small text-body">({[item.kind, certaintyWords(item.certainty)].filter(Boolean).join(", ")})</span>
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
 * `href` (the Sources and credits card, which has its own link) the line ends with the kinds.
 */
export function SourcesLine({ labels, href }: { labels: string[]; href?: string }) {
  if (labels.length === 0) return null;
  return (
    <p className={`text-small text-body ${href ? "border-t border-line pt-3" : ""}`.trim()}>
      <span className="font-semibold">Sources:</span> {labels.join(" · ")}
      {href && (
        <CuratorOnly>
          {" · "}
          <Link href={href} className={LINK}>
            full sources ›
          </Link>
        </CuratorOnly>
      )}
    </p>
  );
}

export interface CiteFacts {
  /** The canonical, absolute address of the page. */
  url: string;
  title: string;
  updatedAt: Date;
  accessed: Date;
}

const day = (date: Date) => date.toISOString().slice(0, 10);

/** "How to cite this page": the permanent address, a one-line citation, the last change and the license. */
export function CiteBlock({ facts }: { facts: CiteFacts }) {
  return (
    <section aria-labelledby="cite" className="rounded-card border border-line bg-surface p-3 text-small text-body">
      <h2 id="cite" className="mb-1 font-semibold text-ink">
        How to cite this page
      </h2>
      <p className="break-words">
        Permanent address:{" "}
        <a href={facts.url} className={LINK}>
          {facts.url}
        </a>
      </p>
      <p className="break-words">
        {SITE_NAME}, &ldquo;{facts.title}&rdquo;, {SITE_NAME}, {facts.url}, accessed {day(facts.accessed)}.
      </p>
      <p>
        Last changed: <time dateTime={day(facts.updatedAt)}>{day(facts.updatedAt)}</time>
      </p>
      <p>
        License:{" "}
        <a href={LICENSE_URL} rel="license" className={LINK}>
          {LICENSE_TEXT}
        </a>
      </p>
    </section>
  );
}
