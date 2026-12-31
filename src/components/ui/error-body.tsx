import Link from "next/link";
import type { ReactNode } from "react";
import { LINK, PAGE_COLUMN, PAGE_TITLE } from "@/components/ui/styles";

/** The words of the error page (a 500): Next.js's error page and the plain public server's. */
export const ERROR_PAGE_WORDS = {
  title: "Something went wrong",
  text: "The page could not be shown. Please try again in a moment.",
} as const;

/**
 * The body of the plain error pages: the removed page (410) and
 * the error page. One heading, plain words and the ways on. It shows no record data and no error
 * details.
 */
export function ErrorBody({ title, children }: { title: string; children: ReactNode }) {
  return (
    <article className={`${PAGE_COLUMN} flex flex-col gap-4 py-6 *:max-w-3xl`}>
      <h1 className={PAGE_TITLE}>{title}</h1>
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
