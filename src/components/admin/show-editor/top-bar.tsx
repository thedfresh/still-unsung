"use client";

import Link from "next/link";
import { SaveProblems } from "@/components/admin/save-problems";
import { Message } from "@/components/admin/ui/components";
import { BADGE_CLASS, BUTTON_CLASS } from "@/components/admin/ui/styles";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { ShowEditData } from "@/lib/shows/edit-types";
import { DraftBar } from "./draft-bar";
import { ReviewPanel } from "./review-panel";
import { ShowNeighbours } from "./show-header";
import type { useShowDraft } from "./use-show-draft";

/** The editor's three columns at 1280 px and wider: the left and right ones are 300 px. The drawer under the top bar lines up with the centre one. */
export const COLUMNS_CLASS = "flex flex-col gap-6 xl:grid xl:min-h-0 xl:flex-1 xl:grid-rows-[minmax(0,1fr)] xl:grid-cols-[18.75rem_minmax(0,1fr)_18.75rem] xl:gap-4";
const DRAWER_CLASS = "flex max-h-[60dvh] flex-col gap-2 overflow-y-auto bg-paper py-2 xl:absolute xl:top-full xl:right-[19.75rem] xl:left-[19.75rem] xl:z-40 xl:max-h-[70dvh] xl:rounded-card xl:border-2 xl:border-ink xl:p-3 xl:shadow-raised";

interface Props {
  show: Pick<ShowEditData, "title" | "neighbours" | "publicHref">;
  draft: ReturnType<typeof useShowDraft>;
  recent: RecentEvidence[];
}

/** The public page link of the top bar. It opens in a new tab, so the draft stays open here. */
function PublicLink({ href }: { href: string | null }) {
  if (!href) return null;
  return (
    <a href={href} target="_blank" rel="noopener" className={`${BUTTON_CLASS.quiet} shrink-0`}>
      Public page <span aria-hidden="true">↗</span>
      <span className="sr-only">(opens in a new tab)</span>
    </a>
  );
}

/**
 * The editor's top bar, one line on a wide screen, and sticky: where the show is, the show's
 * title and band, the shows before and after, the public page, and the draft's count, evidence,
 * Discard and save. Problems, conflicts and the review open in a drawer under it, over the
 * setlist.
 */
export function TopBar({ show, draft, recent }: Props) {
  const count = draft.changes.length;
  const reviewing = draft.reviewing && count > 0;
  const drawer = draft.draftProblem !== null || draft.problems.length > 0 || draft.conflicts.length > 0 || reviewing;
  const band = draft.doc.show.bandLabel;
  return (
    <div className="relative z-30 border-b-2 border-line bg-paper md:sticky md:top-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1.5 xl:h-14 xl:flex-nowrap">
        <nav aria-label="Breadcrumb" className="flex shrink-0 items-center gap-1 text-small">
          <Link href="/admin/shows" className="font-semibold text-gold-darker underline underline-offset-2 hover:text-ink" onClick={draft.keep}>
            Shows
          </Link>
          <span aria-hidden="true">›</span>
        </nav>
        <h1 className="min-w-0 flex-1 truncate text-lead font-semibold text-ink" title={show.title}>
          <span className="sr-only">Edit </span>
          {show.title}
        </h1>
        {band ? <span className={`${BADGE_CLASS.neutral} max-w-40 shrink-0 truncate`}>{band}</span> : null}
        <ShowNeighbours show={show} onLeave={draft.keep} />
        <PublicLink href={show.publicHref} />
        <DraftBar
          count={count}
          choice={draft.choice}
          onChoice={draft.setChoice}
          recent={recent}
          pending={draft.busy}
          reviewing={reviewing}
          onDiscard={draft.discard}
          onSaveOne={draft.saveOne}
          onReview={draft.openReview}
        />
      </div>
      {drawer ? (
        <div className={DRAWER_CLASS}>
          {draft.draftProblem ? <Message tone="error">{draft.draftProblem}</Message> : null}
          <SaveProblems messages={draft.problems} conflicts={draft.conflicts} />
          {reviewing ? <ReviewPanel changes={draft.changes} ticked={draft.ticked} onToggle={draft.toggle} review={draft.review} onSave={draft.saveReviewed} onBack={draft.closeReview} /> : null}
        </div>
      ) : null}
    </div>
  );
}
