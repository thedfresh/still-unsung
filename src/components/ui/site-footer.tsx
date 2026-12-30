import Link from "next/link";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { OUTSIDE_LINK_NOTE } from "@/lib/data/wording";
import { OUTSIDE_LINK } from "@/lib/outside-link";
import { FOOTER_NAV, LICENSE_TEXT, LICENSE_URL } from "@/lib/site-config";

const FOOTER_LINK = "inline-flex min-h-6 items-center text-body underline-offset-3 hover:text-ink hover:underline";

/**
 * The footer (round 3): the footer links, the license line and the small newsletter form. The links
 * have the full width until the form fits beside them on one line; one column on a phone. It reads
 * no session, so every reader gets the same HTML. On a record page the "Cite this page" block
 * (`CiteLine`) is the band above it, so the top edge and most of the top space go.
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface [main:has([data-cite-band])+&]:border-t-0">
      <div className={`${PAGE_COLUMN} grid grid-cols-1 items-start gap-x-10 gap-y-3 py-6 text-small text-body [main:has([data-cite-band])+footer>&]:pt-2 md:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_22rem] xl:grid-rows-[auto_1fr]`}>
        <nav aria-label="Footer" className="md:col-span-2 xl:col-span-1">
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {FOOTER_NAV.map((item) => (
              <li key={item.href}>
                {/* The feed is a file, not a page: a plain link, so the browser loads it whole. */}
                {item.href.endsWith(".xml") ? (
                  <a href={item.href} className={FOOTER_LINK}>
                    {item.label}
                  </a>
                ) : (
                  <Link href={item.href} className={FOOTER_LINK}>
                    {item.label}
                  </Link>
                )}
              </li>
            ))}
          </ul>
        </nav>
        <p className="text-muted xl:col-start-1">
          <a href={LICENSE_URL} {...OUTSIDE_LINK} className="underline underline-offset-3 hover:text-gold-darker">
            {LICENSE_TEXT}<span className="sr-only"> {OUTSIDE_LINK_NOTE}</span>
          </a>
        </p>
        <div className="max-w-md xl:col-start-2 xl:row-span-2 xl:row-start-1">
          <NewsletterForm idPrefix="footer-newsletter" />
        </div>
      </div>
    </footer>
  );
}
