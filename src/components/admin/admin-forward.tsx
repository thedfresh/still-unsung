import { redirect } from "next/navigation";
import { Suspense } from "react";
import { RecordLoading } from "@/components/admin/pane";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { ADMIN_FORWARDS } from "@/lib/admin-nav";

/** Sign-in first, then the old address's new home. */
async function Forward({ from }: { from: string }): Promise<never> {
  await requireAdminPage();
  const forward = ADMIN_FORWARDS.find((f) => f.source === from);
  redirect(forward?.destination ?? "/admin/shows");
}

/**
 * An old admin address that now forwards (HSA-502). It is a page, not a `next.config.ts` redirect,
 * so its answer carries the admin's `X-Robots-Tag: noindex` and a visitor goes to sign in first.
 */
export function AdminForward({ from }: { from: string }) {
  return (
    <Suspense fallback={<RecordLoading />}>
      <Forward from={from} />
    </Suspense>
  );
}
