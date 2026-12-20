import { notFound } from "next/navigation";
import { GuidePageEditor } from "@/components/admin/guide-page-editor";
import { JobCard, jobPage } from "@/components/admin/job-page";
import { SettingsShell } from "@/components/admin/settings-shell";
import { TextLink } from "@/components/admin/ui/components";
import { recentEvidence } from "@/lib/data/changes/admin-save";
import { loadDraft } from "@/lib/data/drafts";
import { getGuidePageEditData } from "@/lib/data/guide-pages";
import { parseId } from "@/lib/ids";
import { GUIDE_PAGES_PATH } from "@/lib/record-links";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Edit guide page" };

/** The editor of one guide page (HSA-629). The HTTP 404 for an unknown ID comes from `src/proxy.ts`, as for a list. */
export default jobPage(async function EditGuidePage({ params }: PageProps<"/admin/guide-pages/[id]">, user) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  const [data, recent, kept] = await Promise.all([getGuidePageEditData(id), recentEvidence(user.id), loadDraft(user, { kind: "guide", key: recordDraftKey(id) })]);
  if (!data) notFound();
  return (
    <SettingsShell href={GUIDE_PAGES_PATH}>
      <JobCard id="guide-page" title={data.draft.title}>
        <TextLink href={GUIDE_PAGES_PATH}>‹ Back to the guide pages</TextLink>
        <p>
          Address name: {data.slug}.{" "}
          {data.publicHref ? (
            <>
              The page is at <TextLink href={data.publicHref}>{data.publicHref}</TextLink> when it is public.
            </>
          ) : null}
        </p>
        <GuidePageEditor data={data} recent={recent} kept={kept} />
      </JobCard>
    </SettingsShell>
  );
});
