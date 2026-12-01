import Link from "next/link";

/**
 * The title of a song in a setlist. It links to the song page when the work has one (HSA-252);
 * otherwise it is plain text (CONVENTIONS section 14).
 */
export function SongTitle({ title, href }: { title: string; href: string | null }) {
  if (!href) return <span className="font-medium text-ink">{title}</span>;
  return (
    <Link href={href} className="font-medium text-ink underline decoration-band-border underline-offset-2 hover:text-gold-darker">
      {title}
    </Link>
  );
}
