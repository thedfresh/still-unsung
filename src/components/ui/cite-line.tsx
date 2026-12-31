import Link from "next/link";
import { CiteCopyButton } from "@/components/ui/cite-copy-button";
import { island } from "@/components/ui/island";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { dayIso, SERVER_ZONE } from "@/lib/cite";
import { OUTSIDE_LINK_NOTE } from "@/lib/data/wording";
import { OUTSIDE_LINK } from "@/lib/outside-link";
import { LICENSE_TEXT, LICENSE_URL, SITE_NAME } from "@/lib/site-config";

const CopyButton = island("cite-copy", CiteCopyButton);

const LINK = "underline underline-offset-3 hover:text-gold-darker";

/**
 * The "Cite this page" block (HSA-653): one folded line at the very bottom of a record page, as the
 * top band of the site footer. The frame draws the footer and knows no page, so the page draws
 * this as the last thing in `<main>`, after its article. The page gives its canonical address and
 * its own title. The citation is the site's one form (`siteCitation`) with the day the reader
 * opened the page: the server writes its own day (US Eastern), and the browser swaps in the
 * reader's day. It is a native `details`: it opens with no script, and its words are in the page.
 * Only the Copy button and the reader's day need a script. A closed block is left out of the
 * printed page. Every record page draws it (`RecordPage` and the show page).
 */
export function CiteLine({ url, title }: { url: string; title: string }) {
  const serverDay = dayIso(new Date(), SERVER_ZONE);
  return (
    <div data-cite-band="" className="mt-auto">
      <div className="border-t border-line bg-surface">
        <details data-testid="cite-line" className={`group ${PAGE_COLUMN} py-2 text-small text-muted print:[&:not([open])]:hidden`}>
          <summary className="inline-flex min-h-6 cursor-pointer list-none items-center gap-2 font-semibold text-ink [&::-webkit-details-marker]:hidden">
            <span aria-hidden="true" className="inline-block transition-transform group-open:rotate-90">
              ▸
            </span>
            Cite this page
          </summary>
          <div className="mt-2 flex flex-col gap-2">
            <CopyButton title={title} url={url} siteName={SITE_NAME} serverDay={serverDay} />
            <p className="break-words">
              License:{" "}
              <a href={LICENSE_URL} {...OUTSIDE_LINK} className={LINK}>
                {LICENSE_TEXT}<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
              </a>
              . The address keeps working. <Link href="/credits#citing" className={LINK}>Citing the archive</Link>
            </p>
          </div>
        </details>
      </div>
    </div>
  );
}
