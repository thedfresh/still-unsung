import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CataloguePanes } from "@/components/admin/catalogue/catalogue-panes";
import { EntityListPane } from "@/components/admin/catalogue/entity-list-pane";
import { entityKindOf } from "@/lib/entity-lists";

/**
 * The catalogue of one kind (HSA-435): the list pane on the left, the record or the empty record
 * pane beside it. The layout stays while the user picks one record after another, so the list
 * keeps its search, page and scroll. It reads no data: the list pane asks an action that checks
 * the sign-in, and each page checks it too.
 */
export default async function CatalogueKindLayout({ children, params }: LayoutProps<"/admin/[kind]">) {
  const kind = entityKindOf((await params).kind);
  if (!kind) notFound();
  return (
    <CataloguePanes
      list={
        <Suspense fallback={<p className="p-4">Loading…</p>}>
          <EntityListPane kind={kind} />
        </Suspense>
      }
    >
      {children}
    </CataloguePanes>
  );
}
