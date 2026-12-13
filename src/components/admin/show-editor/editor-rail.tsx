"use client";

import type { ReactNode } from "react";
import { CloseButton } from "@/components/admin/ui/close-button";
import { LINK_CLASS } from "@/components/admin/ui/styles";
import { Tabs } from "@/components/admin/ui/tabs";
import type { LegacyPart } from "@/lib/shows/legacy-view";
import { LegacyPanel } from "./legacy-panel";

/** The id of the rail's column, for the header's button that opens it as a drawer (HSA-362). */
export const RAIL_ID = "show-editor-rail";

/** The drawer's title, which its × reads: "Close: The old site, …". */
export const RAIL_TITLE = "The old site, public page, history and stored facts";

const TABS = [
  { key: "old", label: "Old site" },
  { key: "public", label: "Public page" },
  { key: "history", label: "History" },
  { key: "stored", label: "Stored facts" },
] as const;
export type RailTab = (typeof TABS)[number]["key"];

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
  /** The open tab. The editor holds it, so a "Changes to this …" link can open the History tab. */
  tab: RailTab;
  onTab: (tab: RailTab) => void;
  /** The History tab's body (HSA-357). */
  history: ReactNode;
  legacy: LegacyPart[] | null;
  publicHref: string | null;
  stored: ReactNode;
  /** Close the rail's drawer (a pane from 900 px to the width of three columns). Null when the drawer is closed. */
  onClose: (() => void) | null;
}

/**
 * The right rail of the show editor: tabs for the old site's data (read-only), the public page,
 * the history of saved changes (HSA-357) and the stored facts. ← and → move between the tabs. As
 * a drawer, it has the shared × in its top-right corner.
 */
export function EditorRail({ tab, onTab, history, legacy, publicHref, stored, onClose }: RailProps) {
  return (
    <div className={`relative flex flex-col gap-3 ${onClose ? "pt-12 @editor:pt-0" : ""}`}>
      {onClose ? (
        // The shared × of a pop-up box (HSA-505), only while the rail overlays as a drawer.
        <div className="@editor:hidden">
          <CloseButton title={RAIL_TITLE} onClose={onClose} />
        </div>
      ) : null}
      <Tabs tabs={TABS} label="Beside the show" initial="old" open={tab} onOpen={onTab}>
        {(open) => (open === "old" ? <LegacyPanel parts={legacy} /> : open === "public" ? <PublicTab href={publicHref} /> : open === "history" ? history : <StoredTab>{stored}</StoredTab>)}
      </Tabs>
    </div>
  );
}
