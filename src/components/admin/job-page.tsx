import { createElement, Suspense, type ReactNode } from "react";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobFrame, type JobProps } from "@/components/admin/job-frame";
import { RecordLoading } from "@/components/admin/pane";
import type { CurrentUser } from "@/lib/roles";

export { JobCard } from "@/components/admin/job-frame";

/**
 * A page of the Changes or Settings job (HSA-541): the sign-in check, then the job's frame
 * (`JobFrame`). Nothing is read before the check.
 */
export async function JobPage(props: JobProps) {
  await requireAdminPage();
  return <JobFrame {...props} />;
}

/**
 * The default export of a Changes or Settings page (HSA-541). It shows "Loading…" while the page
 * reads, and does the sign-in check before `Body` runs. `Body` gets the page's props and the user.
 */
export function jobPage<P extends object>(Body: (props: P, user: CurrentUser) => Promise<ReactNode>): (props: P) => ReactNode {
  async function Checked(props: P) {
    // Sign-in first: nothing is read before this call.
    const user = await requireAdminPage();
    return Body(props, user);
  }
  return function JobRoute(props: P) {
    return <Suspense fallback={<RecordLoading />}>{createElement(Checked, props)}</Suspense>;
  };
}
