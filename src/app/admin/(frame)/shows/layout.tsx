import type { ReactNode } from "react";
import { RecordArea } from "@/components/admin/pane";

/**
 * The shows (HSA-502): the full-width index at `/admin/shows`, or one show at the full width. No
 * list sits beside a show; "Back to Shows" in the record header opens the index as it was. It reads no
 * data: each page checks the sign-in.
 */
export default function ShowsLayout({ children }: { children: ReactNode }) {
  return <RecordArea>{children}</RecordArea>;
}
