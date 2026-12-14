"use client";

import { Card } from "@/components/admin/ui/record-shell";
import { CHOICE_CLASS, CHOICE_INPUT_CLASS, HINT_CLASS } from "@/components/admin/ui/styles";
import { markClass } from "@/components/admin/drafts/marks";
import { setGroomed, type LyricsDoc } from "@/lib/lyrics/draft";
import { LYRICS_GROOMED } from "@/lib/lyrics/draft-changes";

/**
 * The curator's "Lyrics groomed" mark (item 192), a plain switch in the work's facts. It goes into
 * the page's draft and saves with the rest. Nothing sets it from the data.
 */
export function GroomedSwitch({ doc, base, update }: { doc: LyricsDoc; base: LyricsDoc; update: (change: (doc: LyricsDoc) => LyricsDoc) => void }) {
  const groomed = doc.lyricsGroomed ?? base.lyricsGroomed ?? false;
  const changed = groomed !== (base.lyricsGroomed ?? false);
  return (
    <Card id="lyrics-facts" title="About these lyrics" kind="facts">
      <label className={`${CHOICE_CLASS} ${changed ? markClass("changed") : ""}`}>
        <input type="checkbox" role="switch" className={CHOICE_INPUT_CLASS} checked={groomed} aria-checked={groomed} onChange={(e) => update((d) => setGroomed(d, e.target.checked))} />
        {LYRICS_GROOMED}
      </label>
      <p className={HINT_CLASS}>Switch it on when the versions and passages of this song are checked.</p>
    </Card>
  );
}
