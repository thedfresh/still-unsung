import { citeWords } from "@/lib/cite";
import { SITE_NAME } from "@/lib/site-config";

/**
 * The small "How to cite this page" line at the foot of a record page, just above the site footer.
 * The page gives its canonical address and its own title; the server writes the access date once.
 * It is plain HTML: it shows with no script. Only record pages draw it (`RecordPage` and the show page).
 */
export function CiteLine({ url, title }: { url: string; title: string }) {
  const words = citeWords({ title, url, accessed: new Date() });
  return (
    <p data-testid="cite-line" className="mx-auto mt-8 w-full max-w-site break-words px-4 pb-6 text-small text-muted sm:px-6">
      <span className="font-semibold">How to cite this page:</span> {SITE_NAME}, &ldquo;{words.title}&rdquo;,{" "}
      <a href={words.url} className="underline underline-offset-3 hover:text-gold-darker">
        {words.url}
      </a>
      , accessed {words.accessed}.
    </p>
  );
}
