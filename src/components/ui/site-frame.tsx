import Image from "next/image";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { SearchBox } from "@/components/ui/search-box";
import { SiteNav } from "@/components/ui/site-nav";
import { SiteFooter } from "@/components/ui/site-footer";
import { linkedItems, pagesWithContent } from "@/lib/data/menu";
import { MAIN_NAV, SITE_NAME } from "@/lib/site-config";

/** The main menu: `MAIN_NAV` (labels and order) cut to the pages that have real content. */
async function MainNav() {
  await connection();
  return <SiteNav items={linkedItems(MAIN_NAV, await pagesWithContent())} />;
}

/**
 * The frame of every public page: skip link, header, main area and footer. The header is the old
 * site's cream bar (round 3): the logo, which links home, the main menu and the wide search box.
 * From 1024 px the menu is a row of links; below, it sits behind a menu button and the search box
 * takes a row of its own.
 */
export function SiteFrame({ children }: { children: ReactNode }) {
  return (
    <>
      <a
        href="#main"
        className="sr-only rounded-control bg-paper px-4 py-2 font-semibold text-gold-darker focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-30 focus:shadow-raised"
      >
        Skip to main content
      </a>
      <header className="relative z-20 border-b border-tan bg-cream">
        <div className="mx-auto flex w-full max-w-site flex-wrap items-center gap-x-8 gap-y-2 px-4 py-2.5 sm:px-6 lg:h-18 lg:flex-nowrap lg:py-0">
          <Link href="/" className="shrink-0 rounded-control">
            {/* The file is 385 by 276 pixels; it shows 42 or 54 pixels high. */}
            <Image src="/images/still-unsung-logo.png" alt={`${SITE_NAME} home`} width={385} height={276} preload className="h-10.5 w-auto lg:h-13.5" />
          </Link>
          {/* The menu lists only pages with real content (`pagesWithContent`), read at request time. Until it loads, the fallback shows no link that might lead to an empty page. */}
          <Suspense fallback={<nav aria-label="Main" className="ml-auto lg:ml-0" />}>
            <MainNav />
          </Suspense>
          <div className="order-last w-full lg:order-none lg:ml-auto lg:w-auto lg:min-w-56 lg:max-w-130 lg:flex-1">
            <SearchBox />
          </div>
        </div>
      </header>
      <main id="main" tabIndex={-1} className="flex flex-1 flex-col focus:outline-none">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}
