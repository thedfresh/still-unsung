import Image from "next/image";
import { PAGE_TITLE } from "@/components/ui/styles";

/** The alt text of the 404 page's photo: what it shows, for a reader who cannot see it. */
export const NOT_FOUND_PHOTO_ALT = "A dirt road at dusk, running between fields to a line of trees, with a leaning telephone pole beside it, 1942";

/**
 * The body of the 404 page (HSA-321): one plain sentence as the heading, then a framed photo with
 * the quote on its sky, and the photo's credit. The sizes in `.dusk-*` (`globals.css`) are parts of
 * the photo's box, so the quote keeps clear of the telephone pole at every width.
 */
export function NotFoundBody({ quoteClass }: { quoteClass: string }) {
  return (
    <article className="mx-auto flex w-full max-w-207 flex-col items-center gap-4 px-4 pb-8 pt-4 sm:px-6">
      <h1 className={`text-center ${PAGE_TITLE}`}>Error code 404: no page found at this address</h1>
      <figure className="w-full">
        <div className="dusk-box">
          {/* The file is 1717 by 1800 pixels. The box cuts it: more sky and road on a phone. */}
          <Image src="/images/404/road-at-dusk.jpg" alt={NOT_FOUND_PHOTO_ALT} width={1717} height={1800} preload sizes="(min-width: 52rem) 820px, 130vw" className="dusk-photo" />
          <p className={`dusk-quote ${quoteClass}`}>
            <span className="block">If I knew the way,</span> <span className="block pl-[1.6em]">I would take you home</span>
          </p>
        </div>
        <figcaption className="mt-1.5 text-right text-small text-body">Photo: Arthur S. Siegel, “Country road at dusk,” near Detroit, 1942. Library of Congress.</figcaption>
      </figure>
    </article>
  );
}
