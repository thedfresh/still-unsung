/**
 * What the show list is called under its filters (HSA-631, HSA-670, HSA-674): the large title, the
 * tab's title, the breadcrumb's last step and the header's colour. One rule for the server and the
 * browser, so the header follows the filter row. Pure: no database, no React.
 */
import { BAND_GROUP_LABELS, type BandGroup } from "@/lib/band-group";
import { SITE_NAME } from "@/lib/site-config";
import { NO_LINK_FILTERS, type LinkFilters, type PickKey } from "./link-filters";
import { datesInSentence, datesWords, type BrowserFilter } from "./show-filters";
import { KIND_NAMES, tidyKinds } from "./show-kinds";

const ALL_WORDS = "the shows that weren't";

/** Words in a row: "A", "A or B", "A, B or C". */
function joined(words: readonly string[], last: "or" | "and"): string {
  return words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} ${last} ${words[words.length - 1]}`;
}

/** The picked name of one filter, when the archive has it. A name it does not have is in the filter row only. */
function named(links: LinkFilters, key: PickKey) {
  return links.picks.find((pick) => pick.key === key && pick.found > 0) ?? null;
}

/** The names of the band groups picked, without one that repeats the picked band's own name ("Comfort"). */
function groupNames(filter: BrowserFilter, links: LinkFilters): string[] {
  const picked = named(links, "who")?.label;
  return filter.bands.map((group) => BAND_GROUP_LABELS[group]).filter((label) => label !== picked);
}

/** The parts of a title, each null when its filter is not set. */
function partsOf(filter: BrowserFilter, links: LinkFilters) {
  const bands = joined(groupNames(filter, links), "or");
  const player = named(links, "who")?.label ?? "";
  const place = named(links, "place");
  const kinds = joined(tidyKinds(filter.kinds).map((kind) => KIND_NAMES[kind]), "and");
  const facts = [filter.setlist ? "a setlist" : null, filter.rec ? "a recording" : null].filter((one): one is string => one !== null);
  return {
    who: [bands, player].filter(Boolean).join(" with ") || null,
    song: named(links, "song")?.label ?? null,
    place,
    dates: datesInSentence(filter),
    kinds: kinds || null,
    facts: facts.length > 0 ? `with ${joined(facts, "and")}` : null,
  };
}

/**
 * The list in words, starting with `plain` when no band, player or song leads: "Comfort playing Box
 * Of Rain", "Comfort in 1978", "Shows in Portland, OR in 1978 with a recording", "Studio sessions in 1979",
 * "Comfort playing Box Of Rain, concerts with a recording".
 */
function sentence(filter: BrowserFilter, links: LinkFilters): string {
  const { who, song, place, dates, kinds, facts } = partsOf(filter, links);
  const lead = who && song ? `${who} playing ${song}` : (who ?? song);
  const words = [lead ?? kinds ?? "Shows", place && `${place.venue ? "at" : "in"} ${place.label}`, dates].filter(Boolean).join(" ");
  const kindsAfter = lead && kinds ? `, ${kinds.toLowerCase()}` : "";
  return `${words}${kindsAfter}${facts ? ` ${facts}` : ""}${links.all ? ` and ${ALL_WORDS}` : ""}`;
}

/**
 * The show list's large title: the filters by name (`sentence`). Dates alone are the dates' own
 * words ("1978", "April 1978", "May 8"), a place alone is its name, and no filter is "Shows".
 */
export function listHeadingName(filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS): string {
  const { who, song, place, dates, kinds, facts } = partsOf(filter, links);
  if (!who && !song && !kinds && !facts && !links.all) {
    if (dates && !place) return datesWords(filter) ?? "Shows";
    if (place && !dates) return place.label;
  }
  return sentence(filter, links);
}

/**
 * The show list's whole `<title>`: "Shows in 1978 – StillUnsung", "Comfort playing Box Of Rain –
 * StillUnsung", or "Shows – StillUnsung" with no filter. The server's head and the page's own title
 * after a filter change use it.
 */
export function listTitle(filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS): string {
  return `${sentence(filter, links)} – ${SITE_NAME}`;
}

/**
 * The breadcrumb's last step: each filter's name, in the filter row's order ("Comfort, Box Of
 * Rain"). Null with no filter: the list has no breadcrumb.
 */
export function listCrumb(filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS): string | null {
  const names = [
    datesWords(filter),
    ...groupNames(filter, links),
    ...links.picks.map((pick) => pick.label),
    ...tidyKinds(filter.kinds).map((kind) => KIND_NAMES[kind]),
    filter.setlist ? "Has a setlist" : null,
    filter.rec ? "Has a recording" : null,
    links.all ? "With the shows that weren't" : null,
  ].filter((one): one is string => one !== null);
  return names.length > 0 ? names.join(", ") : null;
}

/** The band group that colours the header: the one band picked. Hunter's own colour with none, or with more than one. */
export function listThemeGroup(filter: BrowserFilter, links: LinkFilters = NO_LINK_FILTERS): BandGroup {
  const groups = new Set([...filter.bands, ...links.picks.flatMap((pick) => pick.group ?? [])]);
  return groups.size === 1 ? [...groups][0] : "robert-hunter";
}
