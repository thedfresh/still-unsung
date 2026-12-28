import { connection } from "next/server";
import { Suspense, type ReactNode } from "react";
import { FrameLayout } from "@/components/ui/frame-layout";
import { SiteNav } from "@/components/ui/site-nav";
import { NAV_CLASS } from "@/components/ui/site-nav-parts";
import { mainNavItems } from "@/lib/data/menu";

/** The main menu, read at request time. */
async function MainNav() {
  await connection();
  return <SiteNav items={await mainNavItems()} />;
}

/**
 * The frame of every public page in Next.js (`FrameLayout`). From 1024 px the menu is a row of
 * links; below, it sits behind a menu button and the search box takes a row of its own.
 */
export function SiteFrame({ children, counted = true }: { children: ReactNode; counted?: boolean }) {
  return (
    <FrameLayout
      counted={counted}
      nav={
        // The menu lists only pages with real content (`pagesWithContent`), read at request time. Until it loads, the fallback shows no link that might lead to an empty page.
        <Suspense fallback={<nav aria-label="Main" className={NAV_CLASS} />}>
          <MainNav />
        </Suspense>
      }
    >
      {children}
    </FrameLayout>
  );
}
