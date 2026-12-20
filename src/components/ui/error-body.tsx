import Link from "next/link";
import type { ReactNode } from "react";
import { LINK } from "@/components/ui/styles";

/** The words of the error page (a 500): Next.js's error page and the plain public server's. */
export const ERROR_PAGE_WORDS = {
  title: "Something went wrong",
  text: "The page could not be shown. Please try again in a moment.",
} as const;

/**
 * The body of every error page: the not-found page, the removed page (410) and
 * the error page. One heading, plain words and the ways on. It shows no record data and no error
 * details.
 */
export function ErrorBody({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 py-6 sm:px-6">
      <h1 className="text-section font-semibold text-ink">{title}</h1>
      {children}
      <p className="text-body">
        Use the search box at the top of the page, or go to the{" "}
        <Link href="/" className={LINK}>
          home page
        </Link>{" "}
        or the{" "}
        <Link href="/shows" className={LINK}>
          list of shows
        </Link>
        .
      </p>
    </article>
  );
}
