"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { hiddenCardsStyle, listHeadings, shownIds, type BrowserFilter, type CardSection, type ShowFlags } from "@/lib/shows/show-filters";

/**
 * The style that fades the server-drawn card list (`data-card-list`) while a filter runs
 * (HSA-618). The fade waits 100 ms, so a fast redraw does not flicker.
 */
export const FADING_CARDS_STYLE = "[data-card-list]{opacity:.5;transition:opacity .15s linear .1s}";

/**
 * The filter the cards show (HSA-618). A pill change shows in the row (the count) at once; the
 * cards take it after the browser has drawn that, a frame later. Hiding hundreds of cards can take
 * the browser a while, so the count does not wait for it. `busy` is true until the cards take the
 * filter.
 */
export function useDrawnFilter(filter: BrowserFilter): { drawn: BrowserFilter; busy: boolean } {
  const [drawn, setDrawn] = useState(filter);
  useEffect(() => {
    if (drawn === filter) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A timer set in the frame callback runs after the browser draws that frame.
    const frame = requestAnimationFrame(() => void (timer = setTimeout(() => setDrawn(filter))));
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
    };
  }, [drawn, filter]);
  return { drawn, busy: drawn !== filter };
}

/**
 * A style over server-drawn cards, on only while its page is on screen (HSA-674). Next.js keeps the
 * page a reader left, hidden, for Back; its style would still hide or mark the next page's cards.
 */
export function PageStyle({ css }: { css: string }) {
  const style = useRef<HTMLStyleElement>(null);
  useLayoutEffect(() => {
    const element = style.current;
    if (!element) return;
    element.media = "";
    return () => {
      element.media = "not all";
    };
  }, []);
  return <style ref={style}>{css}</style>;
}

/**
 * The styles over server-drawn cards (HSA-594, HSA-608, HSA-618): one hides the cards and the
 * sections the filter leaves out (`hiddenCardsStyle`), a frame after the change
 * (`useDrawnFilter`); the other fades the list until then (`FADING_CARDS_STYLE`).
 */
export function CardsStyle({ flags, filter, sections }: { flags: readonly ShowFlags[]; filter: BrowserFilter; sections: readonly CardSection[] }) {
  const { drawn, busy } = useDrawnFilter(filter);
  const hidden = hiddenCardsStyle(flags, shownIds(flags, drawn), sections, listHeadings(drawn));
  return (
    <>
      {hidden && <PageStyle css={hidden} />}
      {busy && <style data-fading>{FADING_CARDS_STYLE}</style>}
    </>
  );
}
