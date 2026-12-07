import type { ReactNode } from "react";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { ChangesList } from "@/components/admin/changes/changes-list";
import { ListLayout } from "@/components/admin/list-layout";
import { ButtonLink, Button } from "@/components/admin/ui/components";
import { discardKeptDraftAction } from "@/app/admin/(frame)/changes/drafts/actions";
import { draftHref, draftTitle } from "@/lib/draft-links";
import { listDrafts } from "@/lib/data/drafts";

const utc = (date: Date) => `${date.toISOString().slice(0, 16).replace("T", " ")} UTC`;

/** The list pane of the Drafts tab: the drafts of the signed-in admin. It checks the sign-in first. */
async function DraftsPane() {
  const admin = await requireAdminPage();
  const drafts = await listDrafts(admin);
  return (
    <ChangesList
      active="drafts"
      intro="The unsaved work that you kept, newest first. Only you see your drafts."
      empty="You keep no drafts."
      rows={drafts.map((draft) => {
        const href = draftHref(draft.kind, draft.key);
        const title = draftTitle(draft.kind, draft.key, draft.name);
        return {
          id: `${draft.kind}-${draft.key}`,
          href,
          title,
          meta: `Kept ${utc(draft.updatedAt)}.`,
          current: false,
          actions: (
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={href}>
                Open<span className="sr-only"> {title}</span>
              </ButtonLink>
              <form action={discardKeptDraftAction}>
                <input type="hidden" name="kind" value={draft.kind} />
                <input type="hidden" name="key" value={draft.key} />
                <Button type="submit" variant="danger">
                  Discard<span className="sr-only"> the draft of {title}</span>
                </Button>
              </form>
            </div>
          ),
        };
      })}
    />
  );
}

/** The Drafts tab (HSA-438): your kept drafts in the list pane, what a draft is in the record pane. */
export default function DraftsLayout({ children }: { children: ReactNode }) {
  return <ListLayout pane={<DraftsPane />}>{children}</ListLayout>;
}
