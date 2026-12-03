import Link from "next/link";
import { SMALL_LINK } from "@/components/ui/styles";

/** Plain links to the other pages of a long list: they work with no JavaScript. */
export function Pager({ page, pages, href, label }: { page: number; pages: number; href: (page: number) => string; label: string }) {
  if (pages <= 1) return null;
  return (
    <nav aria-label={label} className="flex flex-wrap items-center gap-3 text-small">
      {page > 1 && (
        <Link href={href(page - 1)} rel="prev" className={SMALL_LINK}>
          Previous page
        </Link>
      )}
      <span>
        Page {page} of {pages}
      </span>
      {page < pages && (
        <Link href={href(page + 1)} rel="next" className={SMALL_LINK}>
          Next page
        </Link>
      )}
    </nav>
  );
}
