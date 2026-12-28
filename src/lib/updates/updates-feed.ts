/**
 * The feed of Recent updates (HSA-659; data-model item 227): one entry per day with a change, in
 * the five listed types of the page, with the day in US Eastern time. Pure: no database. The rows
 * are read by `src/lib/data/public/updates-feed.ts`; the types and their order are the page's
 * (`LISTED_KINDS`), and the lines are the page's words (`wording/updates.ts`).
 */
import type { UpdateGroup } from "@/lib/data/public/recent-updates";
import { UPDATE_KIND_WORDS, updatesFeedTitle, updatesShowWords } from "@/lib/data/wording/updates";
import type { FeedItem } from "@/lib/rss";
import { UPDATES_PATH } from "./updates-view";

/** The time zone whose days the feed uses (proposed in HSA-659; the user confirms it on staging). */
export const FEED_ZONE = "America/New_York";

/** The newest entries that the feed holds (proposed in HSA-659). */
export const FEED_LIMIT = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

const ZONE_PARTS = new Intl.DateTimeFormat("en-CA", { timeZone: FEED_ZONE, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

/** The wall clock of an instant in the feed's zone, as a number of milliseconds since the epoch on a UTC clock. */
function zoneClock(instant: Date): number {
  const part = Object.fromEntries(ZONE_PARTS.formatToParts(instant).map((one) => [one.type, Number(one.value)]));
  return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute, part.second);
}

/** The day of an instant in the feed's zone: yyyy-mm-dd. */
export function feedDayOf(instant: Date): string {
  return new Date(zoneClock(instant)).toISOString().slice(0, 10);
}

/** The first moment of a feed day (yyyy-mm-dd), in the feed's zone. */
export function feedDayStart(day: string): Date {
  const wall = Date.parse(`${day}T00:00:00Z`);
  // Midnight is not in the hour of a clock change, so two passes find the offset.
  let guess = wall - (zoneClock(new Date(wall)) - wall);
  guess = wall - (zoneClock(new Date(guess)) - guess);
  return new Date(guess);
}

/** The feed day after a feed day. */
export function nextFeedDay(day: string): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + DAY_MS).toISOString().slice(0, 10);
}

/** One entry: a day, and the listed types that had a change on it, in the page's order. */
export interface FeedDay {
  day: string;
  groups: UpdateGroup[];
}

/** The body of an entry as HTML: a heading and a list of linked shows for each type. */
export function feedDayHtml(base: string, entry: FeedDay): string {
  return entry.groups
    .map((group) => {
      const shows = group.shows.map((show) => {
        const words = htmlText(updatesShowWords(show.row));
        const name = show.row.href ? `<a href="${attribute(base + show.row.href)}">${words}</a>` : words;
        const lines = show.lines.map((line) => ` – ${htmlText(line)}`).join("");
        return `<li>${name}${lines}</li>`;
      });
      return `<h3>${htmlText(UPDATE_KIND_WORDS[group.kind])}</h3><ul>${shows.join("")}</ul>`;
    })
    .join("");
}

/** Escape text for HTML (the feed escapes the whole body again for XML). */
function htmlText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function attribute(value: string): string {
  return htmlText(value).replace(/"/g, "&quot;");
}

/**
 * The feed's items, newest first: a title, a link to the page, a permanent ID made from the date,
 * and the day's end as the publication time (the entry appears when its day is over).
 */
export function feedItems(base: string, days: readonly FeedDay[]): FeedItem[] {
  return days
    .filter((entry) => entry.groups.length > 0)
    .map((entry) => ({
      title: updatesFeedTitle(entry.day),
      link: `${base}${UPDATES_PATH}`,
      guid: `recent-updates-${entry.day}`,
      published: feedDayStart(nextFeedDay(entry.day)),
      html: feedDayHtml(base, entry),
    }));
}
