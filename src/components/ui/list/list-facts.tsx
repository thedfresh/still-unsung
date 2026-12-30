import type { FactTile } from "@/components/ui/record/fact-tiles";
import { countLabel, LIST_FACT_LABELS, yearSpanText } from "@/lib/data/wording";
import type { ListFacts } from "@/lib/shows/show-filters";

type Span = { first: number; last: number } | null;

/** A counted key fact: the bare number, and its label in the singular under 1. */
function counted(label: string, count: number): FactTile {
  return { label: countLabel(label, count), value: count.toLocaleString("en-US") };
}

/** The years of the list as a key fact, or none when no show has a year. */
function years(span: Span): FactTile[] {
  const text = span ? yearSpanText(span.first, span.last) : null;
  return text ? [{ label: LIST_FACT_LABELS.years, value: text }] : [];
}

/**
 * The key facts of a show list (HSA-670): Shows, Setlists, With a recording, and the Years when
 * given (the whole list; a period's own page leaves them out).
 */
export function showListTiles(facts: ListFacts, span: Span = null): FactTile[] {
  return [counted(LIST_FACT_LABELS.shows, facts.shows), counted(LIST_FACT_LABELS.setlists, facts.setlists), counted(LIST_FACT_LABELS.recordings, facts.recordings), ...years(span)];
}

/** The key facts of the song list: its songs, the archive's setlists and its years. */
export function songListTiles(songs: number, facts: ListFacts, span: Span): FactTile[] {
  return [counted(LIST_FACT_LABELS.songs, songs), counted(LIST_FACT_LABELS.setlists, facts.setlists), ...years(span)];
}

/** The key facts of the place list: venues, towns and countries with a counted show. */
export function placeListTiles(totals: { venues: number; towns: number; countries: number }): FactTile[] {
  return [counted(LIST_FACT_LABELS.venues, totals.venues), counted(LIST_FACT_LABELS.towns, totals.towns), counted(LIST_FACT_LABELS.countries, totals.countries)];
}
