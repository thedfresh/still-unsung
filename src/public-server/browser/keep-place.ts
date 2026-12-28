// Back and Forward return the reader to the same place on every page of the plain public server.
// The browser does this itself when it kept the page (the back-forward cache). It keeps none with a
// player of another site open, for example, and then loads the page again: the players are closed,
// the page is shorter, and its own scroll position points at other text. So each page saves what
// was in view and which `<details>` were open, and a page loaded by Back or Forward puts both back.
// It is part of the one small script every page loads (`loading-bar-start.ts`). No imports.

/** What was in view when the reader left: an element by its order in the page, its first words, and its distance from the top of the window. */
interface Place {
  open: number[];
  at: number;
  words: string;
  top: number;
}

const KEY = "place:";
/** The elements a place can hold on to. */
const ANCHORS = "main :is(a[href], h1, h2, h3, h4, p, li, tr, summary)";
const DETAILS = "main details";
/** The parts of the window to look for an element in, from the top: the middle first, clear of a bar that stays in view. */
const LOOK_AT = [0.5, 0.4, 0.6, 0.3, 0.7, 0.2, 0.8];
/** How often to check the place while the page loads: the browser may set its own position late, and players and pictures load slowly. */
const CHECK_MS = 50;
/** How long to go on after the page has loaded, and at most: a player of another site may never finish. */
const AFTER_LOAD_MS = 1000;
const LONGEST_MS = 8000;
/** What a reader does to move the page; from then on it is theirs. */
const READER_MOVES = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

const keyOf = (win: Window) => KEY + win.location.pathname + win.location.search;
const wordsOf = (element: Element) => (element.textContent ?? "").trim().slice(0, 60);

/** The element of `ANCHORS` in view nearest the middle of the window, or null. */
function inView(win: Window): Element | null {
  for (const part of LOOK_AT) {
    for (const across of [0.5, 0.25, 0.75]) {
      const found = win.document.elementFromPoint(win.innerWidth * across, win.innerHeight * part)?.closest(ANCHORS);
      if (found) return found;
    }
  }
  return null;
}

/** Save the reader's place on this page, for this tab. */
export function savePlace(win: Window): void {
  const doc = win.document;
  const element = inView(win);
  const place: Place = {
    open: [...doc.querySelectorAll<HTMLDetailsElement>(DETAILS)].flatMap((details, i) => (details.open ? [i] : [])),
    at: element ? [...doc.querySelectorAll(ANCHORS)].indexOf(element) : -1,
    words: element ? wordsOf(element) : "",
    top: element ? element.getBoundingClientRect().top : 0,
  };
  try {
    win.sessionStorage.setItem(keyOf(win), JSON.stringify(place));
  } catch {
    // No storage: the browser's own position stands.
  }
}

function readPlace(win: Window): Place | null {
  try {
    return JSON.parse(win.sessionStorage.getItem(keyOf(win)) ?? "null") as Place | null;
  } catch {
    return null;
  }
}

/** Open what was open, then keep the saved element where it was until the page is still or the reader moves it. */
export function restorePlace(win: Window): void {
  const place = readPlace(win);
  if (!place) return;
  const doc = win.document;
  const details = doc.querySelectorAll<HTMLDetailsElement>(DETAILS);
  for (const i of place.open) if (details[i]) details[i].open = true;

  const element = doc.querySelectorAll(ANCHORS)[place.at];
  // Other words: the page changed since. The browser's own position is the better guess.
  if (!element || wordsOf(element) !== place.words) return;

  const settle = () => {
    const off = element.getBoundingClientRect().top - place.top;
    if (Math.abs(off) > 1) win.scrollBy({ top: off, behavior: "instant" });
  };
  const timer = win.setInterval(settle, CHECK_MS);
  const stop = () => {
    win.clearInterval(timer);
    for (const name of READER_MOVES) win.removeEventListener(name, stop);
  };
  for (const name of READER_MOVES) win.addEventListener(name, stop, { passive: true });
  win.setTimeout(stop, LONGEST_MS);
  if (doc.readyState === "complete") win.setTimeout(stop, AFTER_LOAD_MS);
  else win.addEventListener("load", () => win.setTimeout(stop, AFTER_LOAD_MS), { once: true });
  settle();
}

/** Save the place when the reader leaves, and put it back when Back or Forward loaded this page again. */
export function keepPlace(win: Window): void {
  win.addEventListener("pagehide", () => savePlace(win));
  const [load] = win.performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  if (load?.type === "back_forward") restorePlace(win);
}
