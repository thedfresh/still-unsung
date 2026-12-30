import { Suspense, type ReactNode } from "react";
import { PAGE_COLUMN } from "@/components/ui/styles";

/** The plain "Loading…" of a public page while it streams, in the page column (HSA-670). */
export function PageLoading() {
  return <p className={`${PAGE_COLUMN} py-6`}>Loading…</p>;
}

/**
 * A list page's `<article>` (HSA-670) with its whole content in one Suspense boundary: the tinted
 * header counts what the list reads, so it waits for the list. `className` is the page's article class.
 */
export function StreamedArticle({ className, children }: { className: string; children: ReactNode }) {
  return (
    <article className={className}>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </article>
  );
}
