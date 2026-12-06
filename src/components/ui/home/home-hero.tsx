import Image from "next/image";
import Link from "next/link";
import { SearchBox } from "@/components/ui/search-box";
import { SMALL_LINK } from "@/components/ui/styles";
import { SITE_DESCRIPTION, SITE_NAME } from "@/lib/site-config";

/** The photo's alt text: what it shows, for a reader who cannot see it. */
export const HOME_PHOTO_ALT = "Robert Hunter on stage with an acoustic guitar, singing with his eyes closed, early 1980s";

/**
 * The top of the homepage (round 3, HSA-387): the red wordmark across the cream band, the welcome,
 * one large search box (the site's search) and the photo with its credit. On a phone the photo
 * goes under the search box.
 */
export function HomeHero() {
  return (
    <section aria-label="Welcome" className="border-b border-tan bg-cream">
      <div className="mx-auto w-full max-w-site px-4 pt-6 sm:px-6 lg:pt-10">
        <h1>
          {/* The file is 2400 by 172 pixels; it fills the width of the page. */}
          <Image src="/images/title-wide.png" alt={SITE_DESCRIPTION} width={2400} height={172} preload sizes="(min-width: 80rem) 76rem, 100vw" className="h-auto w-full" />
        </h1>
      </div>
      <div className="mx-auto grid w-full max-w-site gap-7 px-4 pb-8 pt-5 sm:px-6 md:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] md:gap-14 lg:pb-12 lg:pt-8">
        <div className="flex min-w-0 flex-col gap-5">
          {/* PLACEHOLDER (F22): this text moves into a guide page (P17) when F22 makes the guide pages. Until then it stays here. */}
          <p className="text-lead text-ink">
            {SITE_NAME} is {SITE_DESCRIPTION.replace(/^The /, "the ")}: a record of the shows Robert Hunter played, the songs he sang and the
            people who played with him.
          </p>
          <div className="max-w-150">
            <SearchBox name="Search the archive" large />
          </div>
        </div>
        <figure className="flex min-w-0 flex-col gap-2 md:max-w-85 md:justify-self-end">
          {/* The file is 496 by 744 pixels. On a phone it is cut to a band around the face. */}
          <Image
            src="/images/hunter-1980s.png"
            alt={HOME_PHOTO_ALT}
            width={496}
            height={744}
            sizes="(min-width: 768px) 340px, 100vw"
            className="h-auto max-h-95 w-full rounded-card object-cover object-[50%_20%] shadow-raised md:max-h-none"
          />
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
