import Link from "next/link";
import { CiteCopyButton } from "@/components/ui/cite-copy-button";
import { island } from "@/components/ui/island";
import { citeBlockWords } from "@/lib/cite";
import { LICENSE_TEXT, LICENSE_URL, SITE_NAME } from "@/lib/site-config";

const CopyButton = island("cite-copy", CiteCopyButton);

const LINK = "underline underline-offset-3 hover:text-gold-darker";

/**
 * The "Cite this page" block (HSA-653): one folded line at the very bottom of a record page, as the
 * top band of the site footer. The frame draws the footer and knows no page, so the page draws
 * this as the last thing in `<main>`, after its article. The page gives its canonical address, its
 * own title and the time of its last change (`updatedAt`, the same value as the structured data's
 * `dateModified`). It is a native `details`: it opens with no script, and its words are in the
 * page. Only the Copy button needs a script. A closed block is left out of the printed page.
 * Every record page draws it (`RecordPage` and the show page).
 */
export function CiteLine({ url, title, updatedAt }: { url: string; title: string; updatedAt: Date }) {
  const words = citeBlockWords({ title, url, updatedAt, siteName: SITE_NAME });
  return (
    <div data-cite-band="" className="mt-auto pt-8">
      <div className="border-t border-line bg-surface">
        <details data-testid="cite-line" className="mx-auto w-full max-w-site px-4 py-4 text-small text-muted sm:px-6 print:[&:not([open])]:hidden">
          <summary className="inline-flex min-h-6 cursor-pointer items-center font-semibold text-ink">Cite this page</summary>
          <div className="mt-2 flex flex-col gap-2">
            <p data-testid="cite-citation" className="break-words">
              {words.citation}
            </p>
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="min-w-0 break-all">
                Permanent address:{" "}
                <a href={words.url} className={LINK}>
                  {words.url}
                </a>
              </span>
              <CopyButton text={words.copyText} />
            </p>
            <p className="break-words">
              License:{" "}
              <a href={LICENSE_URL} className={LINK}>
                {LICENSE_TEXT}
              </a>
              . The address keeps working. <Link href="/credits#citing" className={LINK}>Citing the archive</Link>
            </p>
          </div>
        </details>
      </div>
    </div>
  );
}
