/**
 * The shape of the public band list and band page, and of the people list and person page, as the
 * public read layer returns them (HSA-254). Every value is safe to show: no email, no private
 * name, no private note.
 */
import type { PublicCertainty, PublicDateParts, PublicMention, PublicNote, PublicWrittenAbout } from "./show-types";
import type { PublicTimelineCard } from "./card-types";
import type { PublicOuterLink, PublicShowLabel } from "./work-types";

/** A band named in a line, with its counted shows. */
export interface PublicBandLink {
  id: number;
  /** Null when the band has no page yet: the name shows as plain text. */
  slug: string | null;
  name: string;
  isHunterBand: boolean;
}

/** A band's card in the band list: its shows and its years. */
export interface PublicBandCard extends PublicBandLink {
  /** Counted shows of the band. */
  shows: number;
  /** The show types of its listed shows that do not count ("Studio Session"). */
  uncountedTypes: string[];
  first: number | null;
  last: number | null;
}

/** An act that shared a bill with Hunter's act, a band or a person, with the number of shared shows. */
export interface PublicBillAct {
  kind: "Band" | "Person";
  id: number;
  slug: string | null;
  name: string;
  shared: number;
}

/** The band list (`bandSection`): his main bands, the early and ad hoc bands, the sit-ins, and every act on a bill with him. */
export interface PublicBandList {
  main: PublicBandCard[];
  other: PublicBandCard[];
  sitIn: PublicBandCard[];
  acts: PublicBillAct[];
}

/** A person named in a line, linked when the person has a page. */
export interface PublicPersonLink {
  id: number;
  slug: string | null;
  name: string;
}

/** One member of a band, with the dates of the membership. */
export interface PublicBandMember {
  id: number;
  person: PublicPersonLink;
  instruments: string[];
  /** The member sings (the lineup flag). Who sings which song is on the song page. */
  sings: boolean;
  date: PublicDateParts;
  certainty: PublicCertainty;
}

export interface PublicBandWork {
  id: number;
  title: string;
  slug: string | null;
  certainty: PublicCertainty;
}

/** The bill lines of a band or person (HSA-307): the shows shared with Hunter's act, and those where he opened for the act. */
export interface PublicBill {
  shared: number;
  openedFor: number;
  shows: { show: PublicShowLabel; openedFor: boolean }[];
}

export interface PublicBandPage extends PublicRecordTail {
  id: number;
  slug: string;
  name: string;
  isHunterBand: boolean;
  members: PublicBandMember[];
  totalShows: number;
  /** Listed shows (item 189): the counted ones and the studio sessions and interviews. The rows of the shows list. */
  listedShows: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** Every listed show as a timeline card (`getTimelineCards`, as the year list), in show order. */
  shows: { rows: PublicTimelineCard[] };
  /** Listed shows of another band where this band played a set only. They are not in `totalShows`. */
  setOnlyShows: PublicShowLabel[];
  worksWrittenFor: PublicBandWork[];
  bill: PublicBill;
  /** The band only shared a bill with Hunter: it is only under "Shared bills" in the band list. */
  billAct: boolean;
}

/** What every record page ends with: notes, the sources that write about it, mentions and outside links. */
interface PublicRecordTail {
  notes: PublicNote[];
  writtenAbout: PublicWrittenAbout[];
  mentionedIn: PublicMention[];
  links: PublicOuterLink[];
  /** The record's page text (Markdown with wikilinks), or null (item 144). */
  pageText: string | null;
  updatedAt: Date;
}

/** One row of the people list: a person with instruments, bands and the count of shows. */
export interface PublicPersonRow extends PublicPersonLink {
  instruments: string[];
  bands: PublicBandLink[];
  /** Counted shows the person played at, as a member or a guest. */
  shows: number;
}

export interface PublicPersonList {
  rows: PublicPersonRow[];
  total: number;
  page: number;
  pages: number;
}

/** A band the person was in, with the dates. */
export interface PublicPersonBand {
  id: number;
  band: PublicBandLink;
  instruments: string[];
  sings: boolean;
  date: PublicDateParts;
}

/**
 * One show the person played at: a row of the shows table, which is an island (HSA-611). It holds
 * only what the table draws and sorts by (HSA-620), because the page sends it as JSON too.
 */
export interface PublicPersonShow {
  show: Omit<PublicShowLabel, "placeName">;
  role: "member" | "guest";
  /** The band the person played in, as its link. */
  band: Pick<PublicBandLink, "name" | "slug"> | null;
  /** The show's own band, for the row's colour (not the band the person played in). */
  showBand: { slug: string | null; isHunterBand: boolean } | null;
  instruments: string[];
  certainty: PublicCertainty;
  /** The show type when the show does not count ("Studio Session", "Interview"), else null (item 189). */
  kind: string | null;
}

/** A work the person sang, with the number of shows and the parts sung. */
export interface PublicSungWork {
  workId: number;
  title: string;
  slug: string | null;
  shows: number;
  /** "lead", "harmony" or "backing", with no repeats. */
  roles: string[];
}

export interface PublicPersonCredit {
  id: number;
  work: { title: string; slug: string | null };
  role: string;
  kind: "AS_CREDITED" | "ATTRIBUTED";
  certainty: PublicCertainty;
}

export interface PublicPersonPage extends PublicRecordTail {
  id: number;
  slug: string;
  name: string;
  instruments: string[];
  bands: PublicPersonBand[];
  /** Counted shows the person played at: the totals, first and last. */
  totalShows: number;
  /** Listed shows the person played at (item 189): the rows of the shows list. */
  listedShows: number;
  asMember: number;
  asGuest: number;
  /** The number of public bands across the person's appearances, as member or guest (each band once). */
  bandCount: number;
  first: PublicShowLabel | null;
  last: PublicShowLabel | null;
  /** Every listed show of the person, in show order. */
  shows: { rows: PublicPersonShow[] };
  sang: PublicSungWork[];
  credits: PublicPersonCredit[];
  bill: PublicBill;
}
