import { Suspense, type ReactNode } from "react";
import { ShowListPane } from "@/components/admin/show-list/show-list-pane";
import { ShowPanes } from "@/components/admin/show-list/show-panes";

/**
 * The shows (HSA-439): the list pane on the left, the empty record pane or a show beside it. The
 * layout stays while the user picks one show after another, so the list keeps its search, page and
 * scroll. It reads no data: the list pane asks an API route that checks the sign-in, and each page
 * checks it too.
 */
export default function ShowsLayout({ children }: { children: ReactNode }) {
  return (
    <ShowPanes
      list={
        <Suspense fallback={<p className="p-4">Loading…</p>}>
          <ShowListPane />
        </Suspense>
      }
    >
      {children}
    </ShowPanes>
  );
}
