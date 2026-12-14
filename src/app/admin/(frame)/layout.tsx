import { unstable_rethrow } from "next/navigation";
import { Suspense, type ReactNode } from "react";
import { AdminTopBar } from "@/components/admin/admin-top-bar";
import { SourceInHandProvider, SourceStrip } from "@/components/admin/citations/source-in-hand";
import { OpenGroupsMemory } from "@/components/admin/show-editor/record-group";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { getCurrentUser } from "@/lib/current-user";
import { adminCounts } from "@/lib/data/admin-counts";

/** The signed-in account in the top bar's menu. It checks the sign-in, so a visitor leaves the frame. Sign out is in Your account. */
async function Account() {
  const user = await requireAdminPage();
  return <span className="min-w-0 truncate">Signed in as {user.email}</span>;
}

/**
 * The top bar with the count of what waits: the open previews and the admin's kept drafts, from the
 * one counts module. A visitor who is not an admin sees no number. Server actions that change a
 * preview or a draft read this layout again, so the number follows.
 */
async function TopBar() {
  let count = 0;
  try {
    const user = await getCurrentUser();
    if (user && user.role === "ADMIN" && user.via === "session") count = (await adminCounts(user)).total;
  } catch (err) {
    // Next's own signals (a prerender that waits for the request) go on; only a real failure becomes 0.
    unstable_rethrow(err);
    // A count fails to 0: a failing count must not take down the top bar on every admin page.
    console.error("The Changes count failed", err);
    count = 0;
  }
  return (
    <AdminTopBar
      changesCount={count}
      account={
        <Suspense fallback={null}>
          <Account />
        </Suspense>
      }
    />
  );
}

/**
 * The frame of every admin page (HSA-434, HSA-526), kept across navigation: the top bar of 56 px,
 * and under it the page. `/admin/sign-in` is outside this group. A record's own links are in its
 * `RecordHeader`.
 *
 * Each page's own `requireAdminPage` is the gate. The layout's check is not: it streams inside
 * Suspense, so the page may render first. A job layout must not rely on it.
 */
export default function AdminFrameLayout({ children }: { children: ReactNode }) {
  return (
    <SourceInHandProvider>
      <OpenGroupsMemory>
        {/* The sand ground of the admin (HSA-525): the panes are white cards on it. */}
        <div className="flex min-h-dvh flex-col bg-ground split:h-dvh split:overflow-hidden">
          {/* The blue strip of the source in hand (HSA-501), above the top bar while one is kept. */}
          <SourceStrip />
          {/* The top bar reads the path, which a route with a parameter knows only at run time. */}
          <Suspense fallback={<div aria-hidden className="h-14 shrink-0 border-b border-ground-line bg-ground" />}>
            <TopBar />
          </Suspense>
          <div className="flex min-h-0 min-w-0 flex-1 flex-col split:overflow-hidden">{children}</div>
        </div>
      </OpenGroupsMemory>
    </SourceInHandProvider>
  );
}
