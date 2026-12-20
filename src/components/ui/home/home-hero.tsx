import type { ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { island } from "@/components/ui/island";
import { SearchBox, type SearchBoxProps } from "@/components/ui/search-box";
import { SMALL_LINK } from "@/components/ui/styles";
import { searchPath } from "@/lib/data/search/suggest";
import { HOME_INVITATION, SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

/** The photo's alt text: what it shows, for a reader who cannot see it. */
export const HOME_PHOTO_ALT = "Robert Hunter on stage with an acoustic guitar, singing with his eyes closed, early 1980s";

/** The large search box: the header box's island on the plain public server (HSA-613). */
const HeroSearchBox = island<SearchBoxProps>("search-box", SearchBox);

/**
 * The top of the homepage (round 3, HSA-387 and HSA-390). `examples` is the "For example:" line (`HomeExamples`), which the page streams in: the red wordmark across the cream band,
 * then two columns. The text column holds the welcome in the serif, the invitation to send
 * information, the large search box and its "For example:" searches. The photo column is as high
 * as the text column: the photo fills what the caption leaves and is cut around the face, so it
 * never makes the row taller. On a phone the photo goes under the text, at a fixed height.
 */
export function HomeHero({ examples, pills }: { examples: ReactNode; pills: ReactNode }) {
  return (
    <section aria-label="Welcome" className="border-b border-tan bg-cream">
      <div className="mx-auto w-full max-w-site px-4 pt-6 sm:px-6 lg:pt-10">
        <h1>
          {/* The file is 2400 by 172 pixels; it fills the width of the page. */}
          <Image src="/images/title-wide.png" alt={SITE_DESCRIPTION} width={2400} height={172} preload sizes="(min-width: 80rem) 76rem, 100vw" className="h-auto w-full" />
        </h1>
      </div>
      <div className="mx-auto grid w-full max-w-site gap-7 px-4 pb-8 pt-5 sm:px-6 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-14 lg:pb-12 lg:pt-8">
        <div data-hero-text className="flex min-w-0 flex-col justify-center">
          {/* PLACEHOLDER (F22): this text moves into a guide page when F22 makes the guide pages. Until then it stays here. */}
          <p className="max-w-[36em] font-display text-welcome-phone text-ink md:text-welcome">
            {SITE_NAME} is {SITE_DESCRIPTION.replace(/^The /, "the ")}: a record of the shows Robert Hunter played, the songs he sang and the
            people who played with him.
          </p>
          <p className="mt-3 max-w-[40em] text-body">
            {HOME_INVITATION.before}{" "}
            <Link href={HOME_INVITATION.link.href} className="font-semibold text-gold-darker underline underline-offset-3">
              {HOME_INVITATION.link.label}
            </Link>
            {HOME_INVITATION.after}
          </p>
          <div className="mt-6 max-w-150">
            <HeroSearchBox name="Search the archive" large />
            {examples}
            <div className="mt-3">{pills}</div>
          </div>
        </div>
        <figure className="flex min-w-0 flex-col gap-2 md:w-full md:max-w-85 md:justify-self-end">
          {/* The file is 496 by 744 pixels. It is cut to the box around the face; the box takes the
              column's height on a wide screen and a fixed height on a phone. */}
          <div className="relative h-95 overflow-hidden rounded-card shadow-raised md:h-auto md:min-h-52 md:flex-1">
            <Image src="/images/hunter-1980s.png" alt={HOME_PHOTO_ALT} fill sizes="(min-width: 768px) 340px, 100vw" className="object-cover object-[50%_12%]" />
          </div>
          <figcaption className="text-small text-body">
            Photo: David Saddler, CC BY 2.0.{" "}
            <Link href="/credits#photo-credit" className={SMALL_LINK}>
              Credits and rights
            </Link>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

/** The "For example:" line under the search box: links to searches. Nothing shows when `examples` is empty. */
export function HomeExamples({ examples }: { examples: readonly string[] }) {
  if (examples.length === 0) return null;
  return (
    <p className="mt-2 px-5 text-small text-body">
      For example:{" "}
      {examples.map((text, at) => (
        <span key={text}>
          {at > 0 && ", "}
          <Link href={searchPath(text)} className={SMALL_LINK}>
            {text}
          </Link>
        </span>
      ))}
    </p>
  );
}
