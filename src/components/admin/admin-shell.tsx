import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { AdminHeading } from "@/components/admin/admin-frame-context";
import { Pane } from "@/components/admin/pane";
import { PaneGrid } from "@/components/admin/pane-grid";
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
  /** The list pane, left of the record. A page with no list uses the full width. */
  list?: ReactNode;
  /** The third column, from 1800 px: history and facts kept elsewhere. */
  side?: ReactNode;
  /** The page sits inside a layout that draws the list pane: only the record pane is drawn here. */
  paned?: boolean;
  /** The page draws everything in the record pane, edge to edge: the record frame has its own header and padding (HSA-437). */
  bare?: boolean;
  children: ReactNode;
}

/**
 * The panes of one admin page (HSA-434). The rail, the header and the sign-in check of the frame
 * are in `(frame)/layout.tsx` and stay while the user moves between pages. This fills the header
 * line and draws the optional list, the record and an optional side column. From 900 px the
 * window does not scroll; each pane does. A `wide` page draws its own h1.
 */
export async function AdminShell({ title, wide = false, list, side, paned = false, bare = false, children }: ShellProps) {
  // The page keeps its own sign-in check: nothing is read before this call.
  await requireAdminPage();
  const record = (
    <Pane as="main" id="record" label="Record" className="flex flex-col">
      {bare ? (
        children
      ) : wide ? (
        // From 900 px the columns scroll on their own and run to the card's lower edge: no padding
        // below them, so the sand around the card (HSA-525) costs the show's setlist no row.
        <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 px-4 py-3 sm:px-6 split:relative split:overflow-hidden split:pb-0">{children}</div>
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
        <AdminHeading title={title} />
        {record}
      </>
    );
  }
  return (
    <>
      <AdminHeading title={title} />
      <PaneGrid list={list} side={side}>
        {record}
      </PaneGrid>
    </>
  );
}
