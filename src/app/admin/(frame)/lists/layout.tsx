import { Suspense, type ReactNode } from "react";
import { requireAdminPage } from "@/components/admin/admin-shell";
import { PaneGrid } from "@/components/admin/pane-grid";
import { ListsPane } from "@/components/admin/catalogue/lists-pane";
import { countLists } from "@/lib/data/lists";

/** The list pane of the Lists tab. It reads after its own sign-in check, because a layout is not a gate. */
async function ListsPaneData() {
  await requireAdminPage();
  const lists = await countLists();
  return <ListsPane lists={lists.map(({ config, count }) => ({ slug: config.slug, plural: config.plural, count }))} />;
}

/**
 * The Lists tab of the catalogue (HSA-435): the short lists in the list pane, the open list's
 * values in the record pane. The pane stays while the user opens one list after another.
 */
export default function ListsLayout({ children }: { children: ReactNode }) {
  return (
    <PaneGrid
      list={
        <Suspense fallback={<p className="p-4">Loading…</p>}>
          <ListsPaneData />
        </Suspense>
      }
    >
      {children}
    </PaneGrid>
  );
}
