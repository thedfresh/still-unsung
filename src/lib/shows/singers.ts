/**
 * Who sang one setlist item, decided once for the Complete setlist and its Performance notes
 * (HSA-382). It reads the two answers of the one singer rule that the public rows carry:
 *
 * - the segment's lead entries of the whole row (`songLead`), which name the singer;
 * - else the derived singers: the work's default singers in the lineup (`singersForSegment`).
 *
 * Neither: Hunter sang, or no one is named, and the title stays plain. A lead of one part, a
 * harmony or a backing entry never changes who sang the song (`partSingers`). Pure: no database.
 */
import type { PublicSegment } from "@/lib/data/public/show-types";

export interface ItemSinger {
  /** Null when the entry names no public person. */
  name: string | null;
  personSlug: string | null;
  isHunter: boolean;
}

export interface ItemSingers {
  /** The song's singers in entry order, Hunter too when an entry names him. */
  people: ItemSinger[];
  /** True when someone other than Hunter sang: the title takes the band's singer colour. */
  byOther: boolean;
}

/** No singer: a talk item, or a song with no lead entry and no derived singer. */
export const NO_SINGERS: ItemSingers = { people: [], byOther: false };

export function singersOfItem(segment: Pick<PublicSegment, "vocals" | "derivedSingers">): ItemSingers {
  const leads = segment.vocals.filter((vocal) => vocal.songLead);
  const people: ItemSinger[] =
    leads.length > 0
      ? leads.map((vocal) => ({ name: vocal.name, personSlug: vocal.personSlug, isHunter: vocal.isHunter }))
      : // The derived singers hold Hunter only beside another lead (`singersOfShow`).
        segment.derivedSingers.map((singer) => ({ name: singer.name, personSlug: singer.personSlug, isHunter: singer.isHunter ?? false }));
  return { people, byOther: people.some((person) => !person.isHunter) };
}
