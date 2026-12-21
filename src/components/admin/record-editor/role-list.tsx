import { AdminLink } from "@/components/admin/ui/admin-link";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { privatePillWords, roleShowTagNote } from "@/lib/data/wording";
import type { RoleCard } from "@/lib/people/edit-types";
import { groupCountWords, type CardGroup, type CardRow, type ListCardFacts } from "@/lib/records/list-card";

/** One grid for every row: the date or the name, then the place or the kind (it gives way first). */
const ROW_GRID = "grid min-h-10 grid-cols-[7rem_minmax(0,1fr)] items-center gap-x-2.5 border-b border-hairline px-2.5 text-small last:border-b-0";

/** One row: a link to the record when it has an admin page, plain text when not. */
function Row({ row }: { row: CardRow }) {
  const cells = (
    <>
      <span className="truncate font-semibold tabular-nums" title={row.label}>
        {row.label}
      </span>
      <span className="flex min-w-0 items-baseline gap-2">
        <span className="min-w-0 truncate text-ground-muted" title={row.detail}>
          {row.detail}
        </span>
        {row.tag ? (
          <span data-tag={row.tag} title={roleShowTagNote(row.tag)} className="min-w-0 truncate rounded-full border border-hairline px-1.5 text-label text-ground-muted">
            {row.tag}
          </span>
        ) : null}
      </span>
    </>
  );
  return (
    <li>
      {row.href ? (
        <AdminLink href={row.href} className={`${ROW_GRID} text-ink no-underline hover:bg-panel`}>
          {cells}
        </AdminLink>
      ) : (
        <div className={ROW_GRID}>{cells}</div>
      )}
    </li>
  );
}

/** One group: a strip with its title and its count, or "none", then its rows. */
function Group({ group }: { group: CardGroup }) {
  const id = `role-group-${group.key}`;
  return (
    <section aria-labelledby={id} data-role-group={group.key}>
      <div className="flex items-baseline justify-between gap-3 border-y border-hairline bg-panel px-4.5 py-1.5 text-small font-semibold text-ground-muted">
        <h2 id={id} className="m-0 text-small font-semibold">
          {group.title}
        </h2>
        <span data-role-count>{groupCountWords(group)}</span>
      </div>
      {group.rows.length > 0 ? (
        <ul aria-label={group.title} className="flex flex-col px-2 py-0.5">
          {group.rows.map((row) => (
            <Row key={row.key} row={row} />
          ))}
        </ul>
      ) : null}
      {group.listed > group.rows.length ? <p className={`${HINT_CLASS} px-4.5 py-1.5`}>The first {group.rows.length} of {group.listed} are shown.</p> : null}
    </section>
  );
}

/**
 * The parts of a person's or band's list card that its roles give (HSA-536): the kind line, the
 * name, the summary (not public, then the role line) and the grouped list.
 */
export function roleHead(data: { name: string; roles: RoleCard; draft: { fields: { publicMark: boolean } } }) {
  return {
    kind: data.roles.kind,
    name: data.name,
    pills: [...privatePillWords(data.draft.fields.publicMark), data.roles.line],
    list: <GroupedList groups={data.roles.groups} />,
  };
}

/**
 * The parts of a place's or source's list card that its card facts give (HSA-537): the kind line,
 * the name, the summary (not public, then the card's line) and the grouped list.
 */
export function cardHead(data: { name: string; card: ListCardFacts; draft: { fields: { publicMark: boolean } } }) {
  return {
    kind: data.card.kind,
    name: data.name,
    pills: [...privatePillWords(data.draft.fields.publicMark), data.card.line],
    list: <GroupedList groups={data.card.groups} />,
  };
}

/**
 * The list of a record's list card, under "About this …": one section per group, each with its
 * count or "none". A person's or band's groups are its roles (HSA-536); a place's are its shows
 * and the places inside it, a source's the facts it supports by record kind (HSA-537). A row is a
 * show by its date, a song or a record by its name; a tap opens that record.
 */
export function GroupedList({ groups }: { groups: readonly CardGroup[] }) {
  return (
    <div className="flex min-h-0 flex-col">
      {groups.map((group) => (
        <Group key={group.key} group={group} />
      ))}
    </div>
  );
}
