"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { BackToIndex } from "@/components/admin/back-to-index";
import { LabelsAbove } from "@/components/admin/ui/compact";
import { CardGrid, RecordShell } from "@/components/admin/ui/record-shell";
import { HINT_CLASS } from "@/components/admin/ui/styles";
import { WorkSwitch } from "@/components/admin/ui/work-switch";
import { stepsLabel } from "@/lib/admin-index";
import type { ChangeKind } from "@/lib/changes/draft-change";
import type { RecentEvidence } from "@/lib/data/changes/admin-save";
import type { IndexSteps } from "@/lib/data/index-steps";
import { lyricsCardSummary, versionContextWords } from "@/lib/data/wording/lyric-page";
import { versionName, type LyricsDoc, type LyricsEditData, type VersionDraft } from "@/lib/lyrics/draft";
import { declareVariant, variantVersionChoices } from "@/lib/lyrics/draft-variants";
import { lyricsHref } from "@/lib/record-links";
import { GroomedSwitch } from "./groomed-switch";
import { BackToShow, LyricsNotices, LyricsSaveBar } from "./lyrics-notices";
import { usePromotion } from "./promote-flow";
import { useJoinedLyricsDraft, type JoinedOpen } from "./use-joined-lyrics-draft";
import { useLyricsDraft, type LyricsDraft } from "./use-lyrics-draft";
import { VersionCards } from "./version-cards";
import { VersionList } from "./version-list";
import { LyricsHistory, WhereItVariedGroup } from "./where-it-varied";

/** What `?declare=1` asks (HSA-371, used by the show row): declare a variant, on `version=<id>` when given. */
export interface DeclareAsk {
  versionId: number | null;
}

/** The words version a declare opens on: the one asked for, else the standard, else the first words version; and the new variant's key. */
function declareTarget(doc: LyricsDoc, ask: DeclareAsk): { versionKey: string; variantKey: string } | null {
  const choices = variantVersionChoices(doc);
  const target = choices.find((v) => v.id !== null && v.id === ask.versionId) ?? choices.find((v) => v.key === doc.displayKey) ?? choices[0];
  return target ? { versionKey: target.key, variantKey: declareVariant(doc, target.key).key } : null;
}

/** Declare the variant once, then take `declare` off the address, so a reload does not declare another. */
function useDeclareOnce(declaring: { versionKey: string } | null, draft: LyricsDraft) {
  const done = useRef(false);
  useEffect(() => {
    if (!declaring || done.current) return;
    done.current = true;
    draft.update((d) => declareVariant(d, declaring.versionKey).doc);
    const url = new URL(window.location.href);
    url.searchParams.delete("declare");
    url.searchParams.delete("version");
    // State null, not `history.state`: given its own state, Next.js does not take the new address,
    // so its router keeps `declare`, and a later server action puts it back and declares again.
    window.history.replaceState(null, "", url);
    // Once, on the first render: the draft's later changes are the curator's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

/**
 * A work's lyric page (HSA-369), in the one record shell (HSA-540). The list card, in Hunter's
 * gold, holds "About this song" (back to the song's facts), the versions of the words and of the
 * tune, the selected words version's passages in order, and the song's passages. The panel shows
 * the selected version as open cards, with the save bar at its foot. History opens from the ⋯ menu.
 * One draft, kept on the server; nothing saves on its own. Review and save shows the server's
 * preview, and Save applies it as one change.
 */
export function LyricsEditor({ joined = null, ...props }: PageProps & { kept: unknown; joined?: JoinedOpen | null }) {
  return joined ? <JoinedLyricsEditor {...props} joined={joined} /> : <OwnLyricsEditor {...props} />;
}

/** What the page gives the editor besides the draft: the stored work, the recent evidence, the declare ask and the previous and next songs (HSA-516). */
interface PageProps {
  data: LyricsEditData;
  recent: RecentEvidence[];
  declare?: DeclareAsk | null;
  steps?: IndexSteps;
}

/** The page on its own: its draft is kind `lyrics`, keyed by the work. */
function OwnLyricsEditor({ kept, ...props }: PageProps & { kept: unknown }) {
  return <LyricsPage {...props} draft={useLyricsDraft(props.data, kept)} />;
}

/** The page opened from a show row (HSA-373): its draft is part of the show's draft. */
function JoinedLyricsEditor({ joined, ...props }: PageProps & { kept: unknown; joined: JoinedOpen }) {
  return <LyricsPage {...props} draft={useJoinedLyricsDraft(props.data, joined)} />;
}

const NO_STEPS: IndexSteps = { previous: null, next: null };

/** Why Back, previous and next wait. */
const UNSAVED_WAITS = "Save or discard your changes first.";

/** The list card's summary: how many versions of each kind and how many passages the draft holds. */
function summaryOf(doc: LyricsDoc): string {
  const kept = doc.versions.filter((v) => !v.removed);
  return lyricsCardSummary({ words: kept.filter((v) => v.versionOf === "WORDS").length, tune: kept.filter((v) => v.versionOf === "TUNE").length, passages: doc.passages.filter((p) => !p.removed).length });
}

/** The panel's header: the selected version, the version a promotion makes, or the song's lyrics when none is selected. */
function panelHead(data: LyricsEditData, opened: VersionDraft | null, promoted: string | null): { context: string; name: string } {
  if (promoted !== null) return { context: versionContextWords("WORDS"), name: promoted };
  if (opened) return { context: versionContextWords(opened.versionOf), name: versionName(opened) };
  return { context: "Lyrics", name: `Lyrics of ${data.title}` };
}

function LyricsPage({ data, recent, declare = null, steps = NO_STEPS, draft }: PageProps & { draft: LyricsDraft }) {
  // `?declare=1` (HSA-371): the version it declares on, and the key the new variant gets, are known before the first render.
  const [declaring] = useState(() => (declare ? declareTarget(draft.doc, declare) : null));
  const [openKey, setOpenKey] = useState<string | null>(() => declaring?.versionKey ?? draft.doc.displayKey ?? draft.doc.versions[0]?.key ?? null);
  const [openVariant, setOpenVariant] = useState<string | null>(() => declaring?.variantKey ?? null);
  useDeclareOnce(declaring, draft);
  const [reviewing, setReviewing] = useState(false);
  const [history, setHistory] = useState(false);
  const marks = useMemo(() => new Map<string, ChangeKind>(draft.changes.map((change) => [change.key, change.kind])), [draft.changes]);
  const opened = draft.doc.versions.find((version) => version.key === openKey) ?? null;
  const locked = draft.review.readout !== null || draft.busy;
  // HSA-376: tick the opened version's variants, then make a version from them; it saves on its own.
  const promotion = usePromotion({ data, draft, versionKey: opened?.key ?? null, versionId: opened?.id ?? null, recent, locked });
  const unsaved = draft.reviewChanges.length > 0;
  const waits = unsaved ? UNSAVED_WAITS : null;
  const head = panelHead(data, opened, promotion.listed);
  const props = { data, draft, recent, marks, locked };
  return (
    <>
      <RecordShell
        list={{
          kind: "Work · Lyrics",
          name: data.title,
          summary: summaryOf(draft.doc),
          tone: "gold",
          back: draft.joined ? <BackToShow draft={draft} /> : <BackToIndex waits={waits ? "Save or discard your changes before you go back." : null} />,
          // "About this song" leaves the page: it waits for unsaved changes, as Back does (HSA-541).
          about: { noun: "song", href: `/admin/works/${data.workId}`, note: "titles, credits, page text", waits: waits ? "Save or discard your changes before you open the song." : null },
          aboutSelected: false,
          children: (
            <LabelsAbove value>
              <VersionList {...props} openKey={promotion.listed === null ? openKey : null} onOpen={setOpenKey} promoted={promotion.listed} waiting={promotion.panel !== null || locked} />
            </LabelsAbove>
          ),
        }}
        panel={{
          ...head,
          tools: <WorkSwitch workHref={`/admin/works/${data.workId}`} lyricsHref={lyricsHref(data.workId)} current="lyrics" />,
          steps: { ...steps, label: stepsLabel("/admin/works"), noun: "song", waits },
          menu: { noun: "work", publicHref: data.publicHref ?? null, onHistory: () => setHistory(true) },
          foot: (
            <LyricsSaveBar
              draft={draft}
              recent={recent}
              reviewing={reviewing}
              onReview={() => {
                setReviewing(true);
                draft.openReview();
              }}
            />
          ),
          children: (
            <>
              <LyricsNotices
                draft={draft}
                recent={recent}
                reviewing={reviewing}
                onBack={() => {
                  draft.closeReview();
                  setReviewing(false);
                }}
              />
              <fieldset disabled={locked} className="m-0 min-w-0 border-0 p-0">
                <LabelsAbove value>
                  <CardGrid>
                    <GroomedSwitch doc={draft.doc} base={draft.base} update={draft.update} />
                    {promotion.panel ? (
                      <div className="min-w-0 @3xl:col-span-2">{promotion.panel}</div>
                    ) : opened ? (
                      // Keyed by the version: its menu and cite form close when another version opens.
                      <VersionCards key={opened.key} {...props} version={opened} variantOpen={{ key: openVariant, set: setOpenVariant }} promote={promotion.ticking} />
                    ) : (
                      <p className={HINT_CLASS}>Select a version in the list, or add one.</p>
                    )}
                    <WhereItVariedGroup data={data} doc={draft.doc} version={opened} onOpenVariant={setOpenVariant} unsaved={unsaved} convert={{ evidence: draft.evidence, setEvidence: draft.setEvidence, recent }} />
                  </CardGrid>
                </LabelsAbove>
              </fieldset>
            </>
          ),
        }}
      />
      {history ? <LyricsHistory data={data} leave={draft.keep} unsaved={unsaved} onClose={() => setHistory(false)} /> : null}
    </>
  );
}
