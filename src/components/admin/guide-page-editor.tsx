"use client";

import { EditorForm } from "@/components/admin/record-editor/editor-form";
import { Section, TextField, useFieldBox } from "@/components/admin/record-editor/controls";
import { useRecordDraft } from "@/components/admin/record-editor/use-record-draft";
import { GuideBlockTools } from "@/components/admin/guide-block-tools";
import { TextEditor } from "@/components/admin/ui/text-editor";
import { VisibilitySwitch } from "@/components/admin/ui/visibility-switch";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import { guidePreviewHref } from "@/lib/record-links";
import { takesGuideBlocks } from "@/lib/guide-pages/blocks";
import { buildGuidePageEdits, type GuidePageDraft, type GuidePageEditData } from "@/lib/guide-pages/edits";

/** The body's hint, in the words of the page text's hint. */
const BODY_HINT = "Markdown with wikilinks. It is the text of the page. Type [[ to link a show, song or person.";

function Form({ data, recent, kept }: { data: GuidePageEditData; recent: RecentEvidence[]; kept: unknown }) {
  const draft = useRecordDraft<GuidePageDraft>("guide", data, kept);
  const fieldBox = useFieldBox();
  const set = (patch: Partial<GuidePageDraft>) => draft.setWork((d) => ({ ...d, ...patch }));
  const { work } = draft;
  const takesBlocks = takesGuideBlocks(data.publicHref);
  // The preview reads the kept draft, so keep it first. A failed keep shows its own message.
  const previewPage = async () => {
    if (await draft.flush()) window.open(guidePreviewHref(data.id), "guide-preview");
  };
  return (
    <EditorForm draft={draft} build={() => buildGuidePageEdits(data, draft.rev, draft.base, draft.work)} recent={recent}>
      <Section id="guide-title" title="Title and visibility">
        <div className={fieldBox}>
          <TextField label="Title" value={work.title} onChange={(title) => set({ title })} />
          {data.rulesPage ? (
            <p>The import rules page stays private: only admins and agents read it.</p>
          ) : (
            <VisibilitySwitch title="this guide page" value={work.publicMark} onChange={(publicMark) => set({ publicMark })} />
          )}
        </div>
      </Section>
      <Section id="guide-body" title="Text" kind="notes">
        <TextEditor
          toolbar
          {...(!takesBlocks ? {} : { tools: (insert: (text: string) => void) => <GuideBlockTools insert={insert} />, previewPage })}
          label="Text"
          rows={16}
          hint={!takesBlocks ? BODY_HINT : `${BODY_HINT} Preview opens a new tab with your unsaved text, as readers will see it.`}
          value={work.body}
          onChange={(body) => set({ body })}
        />
      </Section>
    </EditorForm>
  );
}

/**
 * The guide page editor (HSA-629): the title, the public switch and the text, in the same text
 * editor as a record's page text (toolbar and `[[` links). The draft is kept on the server, and
 * the save goes through the shared save (`EditorForm`): one changeset, with Undo. It starts over
 * from the stored page after each save, so the form holds the new `rev`.
 */
export function GuidePageEditor(props: { data: GuidePageEditData; recent: RecentEvidence[]; kept: unknown }) {
  return <Form key={JSON.stringify(props.data.draft) + props.data.rev} {...props} />;
}
