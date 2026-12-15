import { requireAdminPage } from "@/components/admin/admin-shell";
import { JobFrame, type JobProps } from "@/components/admin/job-frame";

export { JobCard } from "@/components/admin/job-frame";

/**
 * A page of the Changes or Settings job (HSA-541): the sign-in check, then the job's frame
 * (`JobFrame`). Nothing is read before the check.
 */
export async function JobPage(props: JobProps) {
  await requireAdminPage();
  return <JobFrame {...props} />;
}
