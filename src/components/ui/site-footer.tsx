import Link from "next/link";
import { Suspense } from "react";
import { AdminLink } from "@/components/ui/admin-link";
import { NewsletterForm } from "@/components/ui/newsletter-form";
import { FOOTER_NAV, LICENSE_TEXT, LICENSE_URL } from "@/lib/site-config";

/** The footer: the small newsletter form, the footer links, the license line and, for an admin, the Admin link. */
export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex w-full max-w-site flex-col gap-4 px-4 py-6 sm:px-6">
        <div className="max-w-md">
          <NewsletterForm idPrefix="footer-newsletter" />
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {FOOTER_NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="inline-flex min-h-6 items-center text-small text-ink underline hover:text-gold-darker">
                  {item.label}
                </Link>
              </li>
            ))}
            <li>
              <Suspense fallback={null}>
                <AdminLink />
              </Suspense>
            </li>
          </ul>
        </nav>
        <p className="text-small text-muted">
          <a href={LICENSE_URL} className="underline hover:text-gold-darker">
            {LICENSE_TEXT}
          </a>
        </p>
      </div>
    </footer>
  );
}
