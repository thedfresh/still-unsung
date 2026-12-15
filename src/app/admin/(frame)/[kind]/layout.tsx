import { notFound } from "next/navigation";
import { RecordArea } from "@/components/admin/pane";
import { entityKindOf } from "@/lib/entity-lists";

/**
 * One catalogue kind (HSA-502): the full-width index at `/admin/<kind>`, or one record at the full
 * width. No list sits beside a record; "Back to <list>" in the record header opens the index as it was.
 * It reads no data: each page checks the sign-in.
 */
export default async function CatalogueKindLayout({ children, params }: LayoutProps<"/admin/[kind]">) {
  if (!entityKindOf((await params).kind)) notFound();
  return <RecordArea>{children}</RecordArea>;
}
