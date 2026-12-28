import { notFound } from "next/navigation";
import { jobPage } from "@/components/admin/job-page";
import { GuideBody } from "@/components/ui/guide-page";
import { loadDraft } from "@/lib/data/drafts";
import { getGuidePageEditData } from "@/lib/data/guide-pages";
import { takesGuideBlocks } from "@/lib/guide-pages/blocks";
import { keptGuideText } from "@/lib/guide-pages/edits";
import { parseId } from "@/lib/ids";
import { recordDraftKey } from "@/lib/validation/drafts";

export const metadata = { title: "Preview of a guide page" };

/**
 * A guide page as readers will see it (HSA-57): the curator's kept draft, else the stored text,
 * public or not, through the public page's own component. It is outside the admin's frame, so the
 * page has its true width. A block that names nothing public says so here; readers see nothing.
 */
export default jobPage(async function GuidePreview({ params }: PageProps<"/admin/guide-pages/[id]/preview">, user) {
  const id = parseId((await params).id);
  if (id === null) notFound();
  const [data, kept] = await Promise.all([getGuidePageEditData(id), loadDraft(user, { kind: "guide", key: recordDraftKey(id) })]);
  if (!data || !takesGuideBlocks(data.publicHref)) notFound();
  const text = keptGuideText(kept) ?? data.draft;
  return (
    <main>
      <p className="bg-ink px-4 py-2 text-small text-paper">Preview{text === data.draft ? "" : " of your unsaved text"}. Only you see this page.</p>
      <GuideBody title={text.title} body={text.body} preview />
    </main>
  );
});
