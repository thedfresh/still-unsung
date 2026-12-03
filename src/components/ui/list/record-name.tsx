import Link from "next/link";
import { LINK, SMALL_LINK } from "@/components/ui/styles";
import { publicHref } from "@/lib/record-links";

/**
 * A record's name as a link to its page, or plain text when it has none yet (CONVENTIONS
 * section 14). `kind` is the record type: "Band", "Person", "Place", "Work" or "Show".
 */
export function RecordName({ kind, name, slug, small = false }: { kind: string; name: string; slug: string | null; small?: boolean }) {
  const href = publicHref(kind, slug);
  return href ? (
    <Link href={href} className={small ? SMALL_LINK : LINK}>
      {name}
    </Link>
  ) : (
    <span>{name}</span>
  );
}
