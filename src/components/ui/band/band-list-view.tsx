import Link from "next/link";
import type { ReactNode } from "react";
import { CountLink } from "@/components/ui/list/count-link";
import { PROVISIONAL } from "@/components/ui/list/list-view";
import { LIST_HEADING } from "@/components/ui/styles";
import { BAND_GROUP_LABELS, bandGroup, type BandGroup } from "@/lib/band-group";
import { groupThemeClass } from "@/lib/band-theme";
import type { PublicBandCard, PublicBandList, PublicBillAct } from "@/lib/data/public/band-types";
import { BAND_LIST_WORDS as WORDS, bandShowsText, showsText, yearSpanText } from "@/lib/data/wording";
import { publicHref } from "@/lib/record-links";

/** A card's name: a link that covers the whole card. The count above it (`COUNT`) keeps its own link. */
const CARD_LINK = "after:absolute after:inset-0 hover:underline focus-visible:underline";
const COUNT = "relative z-10 inline-flex min-h-6 items-center hover:underline focus-visible:underline";

function Section({ id, title, text, children }: { id: string; title: string; text?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3.5">
      <div>
        <h2 id={id} className={LIST_HEADING}>
          {title}
        </h2>
        {text && <p className="text-small text-body">{text}</p>}
      </div>
      {children}
    </section>
  );
}

function CardName({ band }: { band: PublicBandCard }) {
  const href = publicHref("Band", band.slug);
  return href ? (
    <Link href={href} className={CARD_LINK}>
      {band.name}
    </Link>
  ) : (
    band.name
  );
}

function CardShows({ band }: { band: PublicBandCard }) {
  return (
    <CountLink
      count={band.shows + band.uncountedTypes.length}
      text={bandShowsText(band.shows, band.uncountedTypes)}
      path={publicHref("Band", band.slug)}
      section="shows-section"
      opens={`the list of shows by ${band.name}`}
      className={COUNT}
    />
  );
}

/** One of the four main bands: a large card in the band's own colours. */
function MainCard({ band }: { band: PublicBandCard }) {
  const group = bandGroup(band);
  return (
    <li
      className={`${groupThemeClass(group)} relative flex min-h-32 flex-col rounded-b-card border-t-6 border-band-bar bg-band-bg p-3.5 text-small text-body shadow-[inset_0_2px_0_var(--band-bar2)] sm:min-h-37 sm:p-4.5`}
    >
      <span className="mb-auto pb-4 font-display text-2xl leading-tight font-semibold text-band-ink">
        <CardName band={band} />
        {group === "robert-hunter" && <span className="ml-2 font-sans text-small font-medium text-body">{BAND_GROUP_LABELS[group]}</span>}
      </span>
      <span className="text-lead font-semibold text-ink">
        <CardShows band={band} />
      </span>
      <span>{yearSpanText(band.first, band.last)}</span>
    </li>
  );
}

/** The small cards of one section, in the colours of its group. */
function SmallCards({ bands, group }: { bands: PublicBandCard[]; group: BandGroup }) {
  return (
    <ul role="list" className={`${groupThemeClass(group)} grid gap-1.5 sm:grid-cols-2 sm:gap-x-3.5 sm:gap-y-2.5 lg:grid-cols-4`}>
      {bands.map((band) => {
        const years = yearSpanText(band.first, band.last);
        return (
          <li
            key={band.id}
            className="band-stripe relative flex items-baseline justify-between gap-x-3 rounded-r-control bg-band-bg px-3 py-2 sm:flex-col sm:items-start sm:gap-y-0.5"
          >
            <span className="min-w-0 leading-snug font-semibold text-band-ink">
              <CardName band={band} />
            </span>
            <span className="shrink-0 text-small text-body">
              <CardShows band={band} />
              {years && ` · ${years}`}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function ActName({ act }: { act: PublicBillAct }) {
  const href = publicHref(act.kind, act.slug);
  return href ? (
    <Link href={href} className="text-ink underline-offset-3 hover:underline focus-visible:underline">
      {act.name}
    </Link>
  ) : (
    <span>{act.name}</span>
  );
}

/** The band list: his main bands as large cards, the early and ad hoc bands and the sit-ins as small ones, then every act on a bill with him. */
export function BandListView({ list }: { list: PublicBandList }) {
  if (list.main.length + list.other.length + list.sitIn.length + list.acts.length === 0) return <p className="italic text-body">The archive has no band page yet.</p>;
  return (
    <>
      {list.main.length > 0 && (
        <Section id="main-bands" title={WORDS.main}>
          <ul role="list" className="grid grid-cols-2 gap-2.5 sm:gap-3.5 lg:grid-cols-4">
            {list.main.map((band) => (
              <MainCard key={band.id} band={band} />
            ))}
          </ul>
        </Section>
      )}
      {list.other.length > 0 && (
        <Section id="other-bands" title={WORDS.other}>
          <SmallCards bands={list.other} group="ad-hoc" />
        </Section>
      )}
      {list.sitIn.length > 0 && (
        <Section id="sit-ins" title={WORDS.sitIn} text={WORDS.sitInText}>
          <SmallCards bands={list.sitIn} group="guest-appearances" />
        </Section>
      )}
      {list.acts.length > 0 && (
        <Section id="shared-bills" title={WORDS.acts} text={WORDS.actsText}>
          <ul role="list" className="columns-2 gap-x-5 text-show sm:columns-3 sm:gap-x-7 lg:columns-4">
            {list.acts.map((act) => (
              <li key={`${act.kind} ${act.id}`} className="break-inside-avoid py-0.5">
                <ActName act={act} />
                {act.shared > 1 && (
                  <span className="ml-1.5 text-small text-muted">
                    <span aria-hidden="true">({act.shared})</span>
                    <span className="sr-only">{showsText(act.shared)}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </Section>
      )}
      <p className="text-small text-body">{PROVISIONAL}</p>
    </>
  );
}
