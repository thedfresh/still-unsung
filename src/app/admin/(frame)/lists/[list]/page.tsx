import { notFound } from "next/navigation";
import { JobCard, jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { TextLink } from "@/components/admin/ui/components";
import { ListEditor } from "@/components/admin/lists/list-editor";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { getListRows } from "@/lib/data/lists";
import { listConfigBySlug } from "@/lib/lists/config";

export const metadata = { title: "List" };

/** The HTTP 404 for an unknown list comes from `src/proxy.ts`; see the note on the show page. */
export default jobPage(async function List({ params }: PageProps<"/admin/lists/[list]">, user) {
  const config = listConfigBySlug((await params).list);
  if (!config) notFound();
  const [rows, recent] = await Promise.all([getListRows(config), recentEvidence(user.id)]);
  return (
    <SettingsShell href="/admin/lists">
      <JobCard id="list" title={config.plural}>
        <TextLink href="/admin/lists">‹ Back to the lists</TextLink>
        <p>{config.purpose}</p>
        <ListEditor key={config.slug} config={config} rows={rows} recent={recent} />
      </JobCard>
    </SettingsShell>
  );
});
