import Image from "next/image";
import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { island } from "@/components/ui/island";
import { SearchBox } from "@/components/ui/search-box";
import { SiteFooter } from "@/components/ui/site-footer";
import { PAGE_COLUMN } from "@/components/ui/styles";
import { TrafficScript } from "@/components/ui/traffic-script";
import { SITE_LOGO_PATH, SITE_NAME } from "@/lib/site-config";

/** The header search box: an island on the plain public server (HSA-607). */
const HeaderSearchBox = island("search-box", SearchBox);

/**
 * The frame of every public page: skip link, header, main area and footer. The header is the old
 * site's cream bar (round 3): the logo, which links home, the main menu (`nav`) and the wide search
 * box. Next.js (`SiteFrame`) and the plain public server (`PlainFrame`) both draw it; each passes
 * its own menu, and each gives `next/link` and `next/image` their own meaning.
 */
export function FrameLayout({ nav, children, counted = true }: { nav: ReactNode; children: ReactNode; counted?: boolean }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-control bg-paper px-4 py-2 font-semibold text-gold-darker focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-30 focus:shadow-raised"
      >
        Skip to main content
      </a>
      <header className="relative z-20 border-b border-tan bg-cream">
        {/* The page column (`PAGE_COLUMN`): the logo starts at the left edge of every page under it (HSA-670). */}
        <div data-site-header-row className={`${PAGE_COLUMN} flex flex-wrap items-center gap-x-8 gap-y-2 py-2.5 lg:h-18 lg:flex-nowrap lg:py-0`}>
          <Link href="/" className="shrink-0 rounded-control">
            {/* The file is 385 by 276 pixels; it shows 42 or 54 pixels high. */}
            <Image src={SITE_LOGO_PATH} alt={`${SITE_NAME} home`} width={385} height={276} preload className="h-10.5 w-auto lg:h-13.5" />
          </Link>
          {nav}
          <div className="order-last w-full lg:order-none lg:ml-auto lg:w-auto lg:min-w-56 lg:max-w-130 lg:flex-1">
            <HeaderSearchBox />
          </div>
        </div>
      </header>
      {/* No `tabIndex`: with one, iOS puts the focus here on a tap and scrolls to its top on Back (HSA-662). The skip link works without it. */}
      <main id="main" className="flex flex-1 flex-col">
        {children}
      </main>
      <SiteFooter />
      {counted && (
        <Suspense fallback={null}>
          <TrafficScript />
        </Suspense>
      )}
    </>
  );
}
