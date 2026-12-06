"use client";

import type { ReactNode } from "react";
import { BUTTON_CLASS, LINK_CLASS } from "@/components/admin/ui/styles";
import { Tabs } from "@/components/admin/ui/tabs";
import type { LegacyPart } from "@/lib/shows/legacy-view";
import { LegacyPanel } from "./legacy-panel";

/** The id of the rail's column, for the top bar's button that opens it as a drawer (HSA-362). */
export const RAIL_ID = "show-editor-rail";

const TABS = [
  { key: "old", label: "Old site" },
  { key: "public", label: "Public page" },
  { key: "stored", label: "Stored facts" },
] as const;

/** The "Public page" tab: a link and a short note. */
function PublicTab({ href }: { href: string | null }) {
  return (
    <div className="flex flex-col gap-2">
      <h2 className="text-lg font-semibold">Public page</h2>
      {href ? (
        <a href={href} target="_blank" rel="noopener" className={LINK_CLASS}>
          Open the public page <span aria-hidden="true">↗</span>
          <span className="sr-only">(opens in a new tab)</span>
        </a>
      ) : (
        <p>This show has no public page.</p>
      )}
      <p className="text-small">The public page shows the stored show. Your draft shows there only after you save it.</p>
    </div>
  );
}

/** The "Stored facts" tab: the read-only review of the show as stored. */
function StoredTab({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3">
      <h2 className="text-lg font-semibold">Facts kept elsewhere</h2>
      {children}
    </div>
  );
}

interface RailProps {
  legacy: LegacyPart[] | null;
  publicHref: string | null;
  stored: ReactNode;
  /** Close the rail's drawer (900 to 1279 px). Null when the drawer is closed. */
  onClose: (() => void) | null;
}

/**
 * The right rail of the show editor: tabs for the old site's data (read-only) and the public
 * page. ← and → move between the tabs. As a drawer, it ends with a Close button.
 */
export function EditorRail({ legacy, publicHref, stored, onClose }: RailProps) {
  return (
    <div className="flex flex-col gap-3">
      {onClose ? (
        <button type="button" className={`${BUTTON_CLASS.quiet} self-end xl:hidden`} onClick={onClose}>
          Close<span className="sr-only"> the old site, public page and stored facts</span>
        </button>
      ) : null}
      <Tabs tabs={TABS} label="Beside the show" initial="old">
        {(tab) => (tab === "old" ? <LegacyPanel parts={legacy} /> : tab === "public" ? <PublicTab href={publicHref} /> : <StoredTab>{stored}</StoredTab>)}
      </Tabs>
    </div>
  );
}
