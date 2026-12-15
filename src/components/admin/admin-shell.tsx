import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Pane } from "@/components/admin/pane";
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
  /** The page is a record shell (HSA-527) or an index: its cards are its own, so the pane draws none. */
  shell?: boolean;
  children: ReactNode;
}

/**
 * The main pane of an index or a record page (HSA-434), edge to edge: the page draws its own header
 * and padding. The top bar and the sign-in check of the frame are in `(frame)/layout.tsx`. An index
 * or a record shell draws its own cards on the sand (`shell`); a new record's form sits in one white
 * card. The Changes and Settings pages use `JobPage` instead (HSA-541).
 */
export async function AdminShell({ shell = false, children }: ShellProps) {
  // The page keeps its own sign-in check: nothing is read before this call.
  await requireAdminPage();
  return (
    <Pane as="main" id="record" label="Record" card={!shell} className="flex flex-col">
      {children}
    </Pane>
  );
}
