import { AdminLink } from "@/components/admin/ui/admin-link";
import { HIT } from "@/components/admin/ui/styles";

/** The Work / Lyrics switch in the record header of a work and of its lyric page: the other side is a link. */
export function WorkSwitch({ workHref, lyricsHref, current }: { workHref: string; lyricsHref: string; current: "work" | "lyrics" }) {
  const side = (word: string, href: string, on: boolean) =>
    on ? (
      <span aria-current="page" className={`${HIT} inline-flex h-9 items-center rounded-control bg-ink px-3 text-paper`}>
        {word}
      </span>
    ) : (
      <AdminLink href={href} className={`${HIT} inline-flex h-9 items-center rounded-control px-3 text-body hover:bg-surface`}>
        {word}
      </AdminLink>
    );
  return (
    <nav aria-label="Work or lyrics" className="flex shrink-0 items-center rounded-control border-2 border-muted p-0.5 text-small font-semibold">
      {side("Work", workHref, current === "work")}
      {side("Lyrics", lyricsHref, current === "lyrics")}
    </nav>
  );
}
