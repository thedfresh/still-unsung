import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminHeading } from "@/components/admin/admin-frame-context";
import { Pane } from "@/components/admin/pane";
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
  /** The page sits inside a layout that draws the list pane: only the record pane is drawn here. */
  paned?: boolean;
  children: ReactNode;
}

// Static class names, so Tailwind finds them. List 320 px on an iPad, 340 px from 1400 px, 360 px
// from 1800 px. The third column of 340 px shows from 1800 px.
const GRID = {
  record: "grid-cols-1",
  list: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)]",
  side: "min-[1800px]:grid-cols-[minmax(0,1fr)_21.25rem]",
  both: "split:grid-cols-[20rem_minmax(0,1fr)] min-[1400px]:grid-cols-[21.25rem_minmax(0,1fr)] min-[1800px]:grid-cols-[22.5rem_minmax(0,1fr)_21.25rem]",
} as const;

/**
 * The panes of one admin page (HSA-434). The rail, the header and the sign-in check of the frame
 * are in `(frame)/layout.tsx` and stay while the user moves between pages. This fills the header
 * line and draws the optional list, the record and an optional side column. From 900 px the
 * window does not scroll; each pane does. A `wide` page draws its own h1.
 */
export async function AdminShell({ title, wide = false, publicHref, list, side, paned = false, children }: ShellProps) {
  // The page keeps its own sign-in check: nothing is read before this call.
  await requireAdminPage();
  const record = (
    <Pane as="main" id="record" label="Record" className="flex flex-col">
      {wide ? (
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6 split:relative split:overflow-hidden">{children}</div>
      ) : (
        <div className="flex flex-col gap-6 px-4 py-6 sm:px-8 split:py-5">
          <PageHeader title={title} />
          {children}
        </div>
      )}
    </Pane>
  );
  // A page inside a layout that draws the list pane (the catalogue, HSA-435) gives only its record.
  if (paned) {
    return (
      <>
        <AdminHeading title={title} publicHref={publicHref} />
        {record}
      </>
    );
  }
  return (
    <>
      <AdminHeading title={title} publicHref={publicHref} />
      <PaneGrid list={list} side={side}>
        {record}
      </PaneGrid>
    </>
  );
}

/**
 * The grid of the panes: the optional list, the record and an optional side column. A layout uses
 * it to keep its list pane across the records of one kind (HSA-435).
 */
export function PaneGrid({ list, side, children }: { list?: ReactNode; side?: ReactNode; children: ReactNode }) {
  const grid = list ? (side ? GRID.both : GRID.list) : side ? GRID.side : GRID.record;
  return (
    <div className={`grid min-h-0 flex-1 split:grid-rows-[minmax(0,1fr)] ${grid}`}>
      {list ? (
        <Pane as="aside" label="List" className="border-b border-line bg-surface split:border-b-0 split:border-r">
          {list}
        </Pane>
      ) : null}
      {children}
      {side ? (
        <Pane as="aside" label="History and facts" className="hidden border-l border-line bg-surface min-[1800px]:block">
          {side}
        </Pane>
      ) : null}
    </div>
  );
}
