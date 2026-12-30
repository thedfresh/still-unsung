import { Suspense, type ReactNode } from "react";
import { PAGE_COLUMN } from "@/components/ui/styles";

/** The plain "Loading…" of a public page while it streams, in the page column (HSA-670). */
export function PageLoading() {
  return <p className={`${PAGE_COLUMN} py-6`}>Loading…</p>;
}

/**
 * A list page's `<article>` on Next.js (HSA-670). The tinted header (`hero`) is in the page's
 * shell, outside Suspense, so its title is in the HTML with JavaScript off (SEO rules: "Keep
 * title, summary and the main list out of Suspense"). Only the header's parts that read the
 * request stream, each in its own Suspense inside it (`StreamedPart`). The body under it streams.
 */
export function StreamedArticle({ className, hero, children }: { className: string; hero: ReactNode; children: ReactNode }) {
  return (
    <article className={className}>
      {hero}
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </article>
  );
}

/**
 * A part that waits for `value` and draws it (`render`). The header's facts and the body take the
 * same promise, so a page reads its data once.
 */
export async function Resolved<T>({ value, render }: { value: Promise<T>; render: (value: T) => ReactNode }) {
  return render(await value);
}

/** A streamed part of the tinted header, in Suspense: `fallback` until `value` comes. */
export function StreamedPart<T>({ value, render, fallback = null }: { value: Promise<T>; render: (value: T) => ReactNode; fallback?: ReactNode }) {
  return (
    <Suspense fallback={fallback}>
      <Resolved value={value} render={render} />
    </Suspense>
  );
}
