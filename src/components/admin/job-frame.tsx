import type { ReactNode } from "react";
import { TabNav } from "@/components/admin/tab-nav";
import { Message } from "@/components/admin/ui/components";
import { ADMIN_NAV } from "@/lib/admin-nav";

/** The tabs of the Changes job, in order (HSA-438). Rules keeps its old address. */
export const CHANGES_TABS = [
  { id: "previews", label: "Previews", href: "/admin/changes/pending" },
  { id: "drafts", label: "Drafts", href: "/admin/changes/drafts" },
  { id: "rules", label: "Rules", href: "/admin/rules" },
  { id: "log", label: "Log", href: "/admin/changes" },
] as const;

export type ChangesTabId = (typeof CHANGES_TABS)[number]["id"];

/** The tabs of the Settings job: one for each of its pages, from the one list of admin pages. */
export const SETTINGS_TABS = ADMIN_NAV.filter((item) => item.job === "settings").map((item) => ({ id: item.href, label: item.label, href: item.href }));

type Job = { job: "changes"; active: ChangesTabId } | { job: "settings"; active: string | null };
export type JobProps = Job & { title: string; intro?: ReactNode; error?: string | null; children: ReactNode };

/**
 * The frame of a page of the Changes or Settings job (HSA-541), in the admin's look: on the sand
 * ground, the title with the job's tabs as chips, then white cards and index grids. The page
 * scrolls as one; no list sits beside it. `JobPage` draws it after the sign-in check.
 */
export function JobFrame({ title, intro, error, children, ...job }: JobProps) {
  return (
    <main id="record" aria-label={title} className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 p-3 split:overflow-y-auto split:p-5">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="text-[1.375rem] leading-7 font-bold text-ink">{title}</h1>
        {job.job === "changes" ? <TabNav label="Changes" tabs={CHANGES_TABS} active={job.active} /> : <TabNav label="Settings" tabs={SETTINGS_TABS} active={job.active} />}
      </div>
      {intro ? <p className="text-small text-ground-muted">{intro}</p> : null}
      {error ? <Message tone="error">{error}</Message> : null}
      {children}
    </main>
  );
}

/** A white card of a job page: a title, then its content. */
export function JobCard({ title, children, id }: { title: string; children: ReactNode; id: string }) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3 overflow-hidden rounded-admin-card bg-editing px-5 py-4 shadow-soft">
      <h2 id={id} className="text-lead font-semibold text-ink">
        {title}
      </h2>
      {children}
    </section>
  );
}
