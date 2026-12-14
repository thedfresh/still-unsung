import { unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AdminFrameProvider } from "@/components/admin/admin-frame-context";
import { AdminHeader } from "@/components/admin/admin-header";
import { AdminRail } from "@/components/admin/admin-rail";
import { SourceInHandProvider, SourceStrip } from "@/components/admin/citations/source-in-hand";
import { OpenGroupsMemory } from "@/components/admin/ui/record-group";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { getCurrentUser } from "@/lib/current-user";
import { adminCounts } from "@/lib/data/admin-counts";

/** The signed-in account in the header. It checks the sign-in, so a visitor leaves the frame. Sign out is in Your account. */
async function Account() {
  const user = await requireAdminPage();
  return <span className="min-w-0 truncate">Signed in as {user.email}</span>;
}

/**
 * The rail with the badge of what waits: the open previews and the admin's kept drafts, from the
 * one counts module. A visitor who is not an admin sees no number. Server actions that change a
 * preview or a draft read this layout again, so the number follows.
 */
async function Rail() {
  let count = 0;
  try {
    const user = await getCurrentUser();
    if (user && user.role === "ADMIN" && user.via === "session") count = (await adminCounts(user)).total;
  } catch (err) {
    // Next's own signals (a prerender that waits for the request) go on; only a real failure becomes 0.
    unstable_rethrow(err);
    // A badge fails to 0: a failing count must not take down the rail on every admin page.
    console.error("The rail badge count failed", err);
    count = 0;
  }
  return <AdminRail changesCount={count} />;
}

/**
 * The frame of every admin page (HSA-434), kept across navigation: the rail on the left, a header
 * line of 48 px, and under it the page. `/admin/sign-in` is outside this group. A page names its
 * place in the header line through `AdminShell`; a record's own links are in its `RecordHeader`.
 *
 * Each page's own `requireAdminPage` is the gate. The layout's check is not: it streams inside
 * Suspense, so the page may render first. A job layout must not rely on it.
 */
export default function AdminFrameLayout({ children }: { children: ReactNode }) {
  return (
    <AdminFrameProvider>
      <SourceInHandProvider>
      <OpenGroupsMemory>
      {/* The blue strip of the source in hand (HSA-501), above the whole frame while one is kept. */}
      {/* The sand ground of the admin (HSA-525): the panes are white cards on it. */}
      <div className="flex min-h-dvh flex-col bg-ground split:h-dvh split:overflow-hidden">
      <SourceStrip />
      <div className="flex min-h-0 flex-1 split:overflow-hidden">
        {/* The rail and the header read the path, which a route with a parameter knows only at run time. */}
        <Suspense fallback={<div aria-hidden className="w-[var(--spacing-rail)] shrink-0 bg-rail" />}>
          <Rail />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={<div aria-hidden className="min-h-[var(--spacing-header)] border-b border-ground-line bg-ground" />}>
            <AdminHeader
              account={
                <Suspense fallback={null}>
                  <Account />
                </Suspense>
              }
            />
          </Suspense>
          {children}
        </div>
      </div>
      </div>
      </OpenGroupsMemory>
      </SourceInHandProvider>
    </AdminFrameProvider>
  );
}
