import { AdminLink } from "@/components/admin/ui/admin-link";
import { ROW_ABOVE_CLASS, ROW_LINK_CLASS } from "@/components/admin/index/index-grid";
import { IndexTags } from "@/components/admin/index/index-parts";
import type { IndexTag } from "@/lib/data/wording/review";

/**
 * The cells that the catalogue lists share (HSA-531, HSA-532): the name, a year and the page text
 * pill. No content of a `minmax(0px, 1fr)` cell is kept from shrinking, so the name keeps its room
 * at 1080 px and nothing leaves its cell (the lesson of HSA-530).
 */

/**
 * The name cell: the link that opens the record, then the row's tags. The name takes the room it
 * needs; the tags take at most 40% and shrink. `dot`: the band's colour dot before the name, from
 * the row's band theme.
 */
export function NameCell({ href, name, tags, dot = false }: { href: string; name: string; tags: readonly IndexTag[]; dot?: boolean }) {
  const dotClass = dot ? "before:mr-2 before:inline-block before:size-2.5 before:rounded-full before:bg-band-bar before:align-middle before:content-['']" : "";
  return (
    <span className="flex min-w-0 items-center gap-2">
      <AdminLink href={href} data-part="title" className={`${ROW_LINK_CLASS} min-w-0 truncate ${dotClass}`}>
        {name}
      </AdminLink>
      {tags.length > 0 ? (
        <span className={`${ROW_ABOVE_CLASS} flex min-w-0 max-w-[40%] overflow-hidden`}>
          <IndexTags tags={tags} fit />
        </span>
      ) : null}
    </span>
  );
}

/** A year, or a dash when none is known. */
export function YearCell({ year }: { year: number | null | undefined }) {
  return <span className="text-ground-muted">{year ?? "—"}</span>;
}

/** A pill that says whether a piece of work is done: `yes` in its kind's `tint`, else `no` in the muted ink. */
export function MarkPill({ on, yes, no, tint }: { on: boolean; yes: string; no: string; tint: string }) {
  return <span className={`inline-block rounded-full px-2 py-0.5 text-xs ${on ? tint : "bg-index-head text-ground-muted"}`}>{on ? yes : no}</span>;
}

/** The page text pill (HSA-532): "Written" in the notes tint, else "None". */
export function PageTextPill({ written }: { written: boolean }) {
  return <MarkPill on={written} yes="Written" no="None" tint="bg-kind-notes-tint text-kind-notes" />;
}

/** A list of words in one line that ends in "…" when it does not fit, with all of it in its title. */
export function TextCell({ text, muted = false }: { text: string; muted?: boolean }) {
  if (text === "") return <span className="text-ground-muted">—</span>;
  return (
    <span title={text} className={`block truncate ${muted ? "text-ground-muted" : ""}`}>
      {text}
    </span>
  );
}
