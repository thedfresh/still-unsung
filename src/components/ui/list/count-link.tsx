import Link from "next/link";
import { SMALL_LINK } from "@/components/ui/styles";

/**
 * A count is a link to the list it counts, on the record's page (CONVENTIONS section 14). With
 * no record page, or a count of zero, it is plain text.
 */
export function CountLink({
  count,
  text,
  path,
  section,
  opens,
  plainClassName,
  className = SMALL_LINK,
}: {
  count: number;
  /** The count in words: "3 shows", "Played once". */
  text: string;
  /** The record's page, or null when it has none. */
  path: string | null;
  /** The id of the list's section on that page. */
  section: string;
  /** For a screen reader: what the link opens, "the list of shows by Roadhog". */
  opens: string;
  plainClassName?: string;
  /** The classes of the link, for a count on a band's colour. */
  className?: string;
}) {
  if (count === 0 || !path) return <span className={plainClassName}>{text}</span>;
  return (
    <Link href={`${path}#${section}`} className={className}>
      {text}
      <span className="sr-only">, open {opens}</span>
    </Link>
  );
}
