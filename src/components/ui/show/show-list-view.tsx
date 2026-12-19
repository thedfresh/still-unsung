import Link from "next/link";
import type { PublicShowList, ShowListMatch } from "@/lib/data/public/show-list-types";
import { SMALL_LINK } from "@/components/ui/styles";

const KIND_WORDS: Record<ShowListMatch["kind"], string> = { song: "Songs", place: "Places", band: "Bands", person: "People" };

const UNMATCHED_WORDS: Record<PublicShowList["unmatched"][number], string> = {
  song: "No song in the archive has that title or name.",
  place: "No place in the archive has that name.",
  who: "No band or person in the archive has that name.",
};

/** The records that a link's text filters found (song, band or person, place), each a link to its page. */
export function ShowListMatches({ list }: { list: Pick<PublicShowList, "matches" | "unmatched"> }) {
  const kinds = (Object.keys(KIND_WORDS) as ShowListMatch["kind"][]).filter((kind) => list.matches.some((m) => m.kind === kind));
  if (kinds.length === 0 && list.unmatched.length === 0) return null;
  return (
    <div className="flex flex-col gap-1 text-small text-body">
      {kinds.map((kind) => (
        <p key={kind}>
          <span className="font-semibold text-ink">{KIND_WORDS[kind]} found: </span>
          {list.matches
            .filter((m) => m.kind === kind)
            .map((m, i) => (
              <span key={`${m.name}-${i}`}>
                {i > 0 && ", "}
                {m.href ? (
                  <Link href={m.href} className={SMALL_LINK}>
                    {m.name}
                  </Link>
                ) : (
                  m.name
                )}
              </span>
            ))}
        </p>
      ))}
      {list.unmatched.map((kind) => (
        <p key={kind} className="font-semibold text-ink">
          {UNMATCHED_WORDS[kind]}
        </p>
      ))}
    </div>
  );
}
