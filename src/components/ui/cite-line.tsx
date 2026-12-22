import { citeWords } from "@/lib/cite";
import { SITE_NAME } from "@/lib/site-config";

/**
 * The "How to cite this page" line: the top band of the site footer on a record page. The frame
 * draws the footer and knows no page, so the page draws this band as the last thing in `<main>`,
 * after its article: same ground and column as `SiteFooter`, which drops its own top edge under it.
 * The page gives its canonical address and its own title; the server writes the access date once.
 * It is plain HTML: it shows with no script. Only record pages draw it (`RecordPage` and the show page).
 */
export function CiteLine({ url, title }: { url: string; title: string }) {
  const words = citeWords({ title, url, accessed: new Date() });
  return (
    <div data-cite-band="" className="mt-auto pt-8">
      <div className="border-t border-line bg-surface">
        <p data-testid="cite-line" className="mx-auto w-full max-w-site break-words px-4 pt-8 text-small text-muted sm:px-6 md:pt-10">
      <span className="font-semibold">How to cite this page:</span> {SITE_NAME}, &ldquo;{words.title}&rdquo;,{" "}
      <a href={words.url} className="underline underline-offset-3 hover:text-gold-darker">
        {words.url}
      </a>
      , accessed {words.accessed}.
        </p>
      </div>
    </div>
  );
}
