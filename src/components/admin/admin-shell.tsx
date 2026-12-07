import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { signOut } from "@/auth";
import { AdminCrumb } from "@/components/admin/admin-crumb";
import { AdminRail } from "@/components/admin/admin-rail";
import { PageHeader } from "@/components/admin/ui/components";
import { getCurrentUser } from "@/lib/current-user";
import { AppError } from "@/lib/errors";
import type { CurrentUser } from "@/lib/roles";

/** The admin page user: an ADMIN who signed in with a session. Anyone else leaves the page. */
export async function requireAdminPage(): Promise<CurrentUser> {
  let user: CurrentUser | null = null;
  try {
    user = await getCurrentUser();
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
  }
  if (!user) redirect("/admin/sign-in");
  // A token never opens an admin page; the admin pages are for people.
  if (user.role !== "ADMIN" || user.via !== "session") redirect("/admin/sign-in?error=AccessDenied");
  return user;
}

interface ShellProps {
  title: string;
  /** The page draws its own h1 and fills the record pane. */
  wide?: boolean;
  /** The public page of this record: the header shows "Public page ↗". */
  publicHref?: string;
  /** The list pane, left of the record. A page with no list uses the full width. */
  list?: ReactNode;
  /** The third column, from 1800 px: history and facts kept elsewhere. */
  side?: ReactNode;
  children: ReactNode;
}

const HIT = "relative after:absolute after:-inset-y-1 after:inset-x-0";
const PANE = "min-h-0 min-w-0 split:overflow-y-auto";

// Static class names, so Tailwind finds them. List 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px. The third column of 340 px shows from 1800 px.
const GRID = {
  record: "grid-cols-1",
  list: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  side: "min-[1800px]:grid-cols-[minmax(0,1fr)_21.25rem]",
  both: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)_21.25rem]",
} as const;

/**
 * The frame of every admin page (HSA-434): the rail on the left, a header line of 40 px, and under
 * it the panes: an optional list, the record, an optional side column. From 900 px the page does
 * not scroll; each pane scrolls on its own. A `wide` page draws its own h1.
 */
export async function AdminShell({ title, wide = false, publicHref, list, side, children }: ShellProps) {
  const user = await requireAdminPage();
  const grid = list ? (side ? GRID.both : GRID.list) : side ? GRID.side : GRID.record;
  return (
    <div className="flex min-h-dvh split:h-dvh split:overflow-hidden">
      <AdminRail />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex min-h-[var(--spacing-header)] flex-wrap items-center justify-between gap-x-4 border-b border-line bg-paper px-4 split:h-[var(--spacing-header)] split:flex-nowrap">
          <AdminCrumb title={title} />
          <div className="flex min-w-0 items-center gap-3 text-small text-muted">
            {publicHref ? (
              <Link href={publicHref} className={`${HIT} inline-flex h-9 shrink-0 items-center font-semibold text-body underline-offset-4 hover:text-gold-darker hover:underline`}>
                Public page ↗
              </Link>
            ) : null}
            <form
              action={async () => {
                "use server";
                await signOut({ redirectTo: "/admin/sign-in" });
              }}
              className="flex min-w-0 items-center gap-3"
            >
              <span className="min-w-0 truncate">Signed in as {user.email}</span>
              <button
                type="submit"
                className={`${HIT} inline-flex h-9 shrink-0 items-center rounded-control border-2 border-muted bg-paper px-3 text-small font-semibold text-body hover:border-ink hover:bg-surface`}
              >
                Sign out
              </button>
            </form>
          </div>
        </header>
        <div className={`grid min-h-0 flex-1 split:grid-rows-[minmax(0,1fr)] ${grid}`}>
          {list ? (
            <aside aria-label="List" className={`${PANE} border-b border-line bg-surface split:border-b-0 split:border-r`}>
              {list}
            </aside>
          ) : null}
          <main
            id="record"
            className={
              wide
                ? "flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6 split:relative split:overflow-hidden"
                : `${PANE} flex flex-col gap-6 px-4 py-6 sm:px-8 split:py-5`
            }
          >
            {wide ? null : <PageHeader title={title} />}
            {children}
          </main>
          {side ? (
            <aside aria-label="History and facts" className={`${PANE} hidden border-l border-line bg-surface min-[1800px]:block`}>
              {side}
            </aside>
          ) : null}
        </div>
      </div>
    </div>
  );
}
