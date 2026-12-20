import type { Metadata } from "next";
import type { ReactNode } from "react";
import { FrameLayout } from "@/components/ui/frame-layout";
import { RootDocument } from "@/components/ui/root-document";
import type { NavItem } from "@/components/ui/site-nav-parts";
import { ROOT_METADATA } from "@/lib/seo/page-metadata";
import { HeadTags } from "@/public-server/head-tags";
import { PlainNav } from "@/public-server/plain-nav";

/**
 * What every page of the plain server shares: the stylesheet's address, the main menu's items, and
 * the address of the loading bar's script (HSA-619; none on the 500 page).
 */
export interface FrameData {
  stylesheet: string;
  nav: readonly NavItem[];
  loadingBar?: string;
}

/** The site frame of the plain public server: `FrameLayout`, as in Next.js, with the no-script menu. */
export function PlainFrame({ nav, pathname, children }: { nav: readonly NavItem[]; pathname: string; children: ReactNode }) {
  return <FrameLayout nav={<PlainNav items={nav} pathname={pathname} />}>{children}</FrameLayout>;
}

/**
 * A whole page of the plain public server: the root document, the head from the page's metadata
 * over the root layout's, the stylesheet, the loading bar's script, and the page in the site frame.
 */
export function PlainDocument({ metadata, frame, pathname, children }: { metadata: Metadata; frame: FrameData; pathname: string; children: ReactNode }) {
  return (
    <RootDocument
      head={
        <>
          <HeadTags metadata={{ ...ROOT_METADATA, ...metadata }} />
          <link rel="stylesheet" href={frame.stylesheet} />
          {/* A module script runs after the page is parsed (`defer` says so); with no script, links work as before. */}
          {frame.loadingBar ? <script type="module" defer src={frame.loadingBar} /> : null}
        </>
      }
    >
      <PlainFrame nav={frame.nav} pathname={pathname}>
        {children}
      </PlainFrame>
    </RootDocument>
  );
}
