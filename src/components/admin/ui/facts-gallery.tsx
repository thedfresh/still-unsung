"use client";

import { useState } from "react";
import { CiteMark } from "@/components/admin/citations/cite-mark";
import { CitingArea } from "@/components/admin/citations/cite-panel";
import { useSourceInHand } from "@/components/admin/citations/source-in-hand";
import { Line } from "@/components/admin/ui/compact";
import { HowSure } from "@/components/admin/ui/fact-line";
import { Part } from "@/components/admin/ui/gallery-part";
import { addCitation, type PanelCitation } from "@/lib/citations/cite";
import { STATE_ROLES } from "@/lib/colour-roles";
import { OWN_KNOWLEDGE } from "@/lib/evidence-choice";

/** The colour roles: the ground, the editing white, the Save gold and each state colour with its word. */
function RolesPart() {
  return (
    <Part id="roles" title="Colour roles">
      <div className="flex flex-wrap gap-4">
        <div className="flex h-24 w-56 items-center justify-center rounded-card bg-ground p-3 text-small">
          <span className="rounded-inner-card bg-editing p-2 shadow-soft">White: what is being edited, on the sand ground</span>
        </div>
        <div className="flex h-24 items-center">
          <span className="rounded-button bg-gold px-3.5 py-2 text-small font-semibold text-ink">Save</span>
          <span className="ml-3 text-small text-muted">Filled gold is only for Save.</span>
        </div>
      </div>
      <ul className="flex flex-wrap gap-3">
        {STATE_ROLES.map((role) => (
          <li key={role.token} className="flex items-center gap-2 text-small">
            <span className={`rounded-pill border px-2 font-semibold ${role.className}`}>{role.word}</span>
            <span className="text-body">{role.means}</span>
          </li>
        ))}
      </ul>
    </Part>
  );
}

/** One how-sure word in each of its four levels. */
function FactLineStates() {
  const [levels, setLevels] = useState({ a: "CONFIRMED", b: "PROBABLE", c: "POSSIBLE", d: "UNKNOWN" });
  return (
    <div className="flex flex-col gap-1 rounded-card bg-editing p-3">
      {(
        [
          ["a", "Date"],
          ["b", "Place"],
          ["c", "Time"],
          ["d", "Status"],
        ] as const
      ).map(([key, label]) => (
        <Line key={key} label={label}>
          <span className="text-small">A value of the fact</span>
          <HowSure fact={`the ${label.toLowerCase()} (gallery)`} value={levels[key]} onChange={(value) => setLevels((l) => ({ ...l, [key]: value }))} />
        </Line>
      ))}
    </div>
  );
}

/** A cite mark in its states: not cited, cited, and (with a source in hand) a one-click cite. */
function CiteStates() {
  const [rows, setRows] = useState<PanelCitation[]>([]);
  const { keep, hand } = useSourceInHand();
  const props = {
    name: "the show",
    evidence: OWN_KNOWLEDGE,
    recent: [],
    recordings: [],
    pending: false,
    offShow: true,
    // The sample source is invented: the server has no record of it to check.
    stored: async () => true,
    onAdd: (aspect: string | null, values: Parameters<typeof addCitation>[3]) => setRows((list) => addCitation(list, `cite-new${list.length + 1}`, aspect, values)),
    onEdit: () => undefined,
    onRemove: () => undefined,
  };
  const cited: PanelCitation[] = [{ key: "cite-1", id: 1, rev: 0, aspect: "SHOW_DATE", sourceId: 1, recordingId: null, contributorId: null, label: 'source "An invented notebook"', sourceTitle: "An invented notebook", place: "p. 4", citedOn: "", excerpt: "", note: "", removed: false }];
  return (
    <div className="flex flex-col gap-2 rounded-card bg-editing p-3">
      {/* The cite form takes this box's place while it is open, as it takes a record's panel (HSA-539). */}
      <CitingArea noun="design page">
      <Line label="Not cited">
        <span className="text-small">Cite mark with no source</span>
        <CiteMark {...props} aspect="SHOW_DATE" citations={[]} context="gallery, not cited" />
      </Line>
      <Line label="Cited">
        <span className="text-small">Cite mark with one source</span>
        <CiteMark {...props} aspect="SHOW_DATE" citations={cited} context="gallery, cited" />
      </Line>
      <Line label="Your own">
        <span className="text-small">Try it: click Cite to open the cite form</span>
        <CiteMark {...props} aspect="SHOW_DATE" citations={rows} context="gallery, try it" />
      </Line>
      <p className="flex flex-wrap items-center gap-2 text-small">
        {hand ? "A source is in hand: the marks above cite it in one click." : "No source in hand."}
        <button type="button" className="underline" onClick={() => (hand ? undefined : keep({ sourceId: 1, title: "An invented notebook", place: "p. 4", excerpt: "", note: "" }))} disabled={!!hand}>
          Keep a sample source in hand
        </button>
      </p>
      </CitingArea>
    </div>
  );
}

/** The fact line, the cite mark with its form and the source in hand, in their states. */
export function FactsPart() {
  return (
    <>
      <RolesPart />
      <Part id="fact-line" title="Fact line">
        <p>The label sits left of the value; the how-sure word and the cite mark follow. Click a word for the four levels.</p>
        <FactLineStates />
      </Part>
      <Part id="cite" title="Cite mark, cite form and source in hand">
        <p>The cite form takes the place of the panel&apos;s cards. The blue bar sits at the top of the frame, above the top bar, while a source is in hand.</p>
        <CiteStates />
      </Part>
    </>
  );
}
