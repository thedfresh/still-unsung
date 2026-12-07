import Link from "next/link";
import { Suspense } from "react";
import { CiteLine } from "@/components/ui/cite-line";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { COUNTS_NOTE, FOOTER_NAV, LICENSE_TEXT, LICENSE_URL } from "@/lib/site-config";

const FOOTER_LINK = "inline-flex min-h-6 items-center text-body underline-offset-3 hover:text-ink hover:underline";

/**
 * The footer (round 3): the footer links and the license line on the left, the small newsletter
 * form on the right; one column on a phone. It reads no session, so every reader gets the same
 * HTML (architecture 6.4).
 */
export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line bg-surface">
      <div className="mx-auto grid w-full max-w-site grid-cols-1 items-start gap-6 px-4 py-8 text-small text-body sm:px-6 md:grid-cols-[1.2fr_1fr] md:gap-10 md:py-10">
        <div className="flex flex-col gap-3">
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-x-5 gap-y-1">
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
          <p className="text-muted">
            <a href={LICENSE_URL} className="underline underline-offset-3 hover:text-gold-darker">
              {LICENSE_TEXT}
            </a>
            . {COUNTS_NOTE}
          </p>
          <Suspense fallback={null}>
            <CiteLine />
          </Suspense>
        </div>
        <div className="max-w-md">
          <NewsletterForm idPrefix="footer-newsletter" />
        </div>
      </div>
    </footer>
  );
}
