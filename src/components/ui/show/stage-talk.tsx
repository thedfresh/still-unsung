import Link from "next/link";
import { PublicText } from "@/components/ui/public-text";
import { SectionHeading } from "@/components/ui/section-heading";
import { UncertainMark } from "@/components/ui/uncertain-mark";
import { MORE_TALK_WORDS, SHOW_SECTION_TITLES, attributedWords, quotedWords } from "@/lib/data/wording";
import type { StageTalkEntry, TalkLine } from "@/lib/shows/setlist";

/** The speaker's name before the words: "Audience: ". */
function Speaker({ speaker }: { speaker: NonNullable<TalkLine["speaker"]> }) {
  return (
    <span data-speaker="">
      <span className="font-semibold">{speaker.name}</span>
      <UncertainMark doubt={speaker.doubt} />:{" "}
    </span>
  );
}

/** A fragment inside an exchange, as a direction in the words' own marks: "[Hunter sings a fragment of A]". */
function TalkFragment({ fragment }: { fragment: NonNullable<TalkLine["fragment"]> }) {
  return (
    <em data-talk-fragment="">
      [{fragment.lead}{" "}
      {fragment.href ? (
        <Link href={fragment.href} className="underline">
          {fragment.title}
        </Link>
      ) : (
        fragment.title
      )}
      <UncertainMark doubt={fragment.doubt ?? null} />]{" "}
    </em>
  );
}

/** A line's text: a summary as it is, words after a name with no quote marks, other words in quotes. */
function lineSource(line: TalkLine, text: string): string {
  if (!line.isWords) return text;
  return line.speaker || line.fragment ? attributedWords(text) : quotedWords(text);
}

/** What stands before a line's words: the fragment, else the speaker, else nothing. */
function lineLeading(line: TalkLine) {
  if (line.fragment) return <TalkFragment fragment={line.fragment} />;
  return line.speaker ? <Speaker speaker={line.speaker} /> : undefined;
}

/** One entry: its lead, then a quote per turn and a line per fragment. */
function TalkItem({ entry }: { entry: StageTalkEntry }) {
  return (
    <li id={`talk-${entry.number}`}>
      <p className="text-small font-semibold text-body">
        {entry.lead}
        {entry.interview && (
          <span className="font-normal">
            {" "}
            · <em>{entry.interview}</em>
          </span>
        )}
      </p>
      {entry.lines.map((line) =>
        line.text ? (
          <blockquote key={line.id} className={`max-w-[66ch] text-body not-first-of-type:mt-1.5 ${line.isWords ? "whitespace-pre-line" : ""}`.trim()}>
            <PublicText source={lineSource(line, line.text)} leading={lineLeading(line)} />
          </blockquote>
        ) : (
          line.fragment && (
            <p key={line.id} className="mt-1.5 max-w-[66ch] text-body">
              {lineLeading(line)}
            </p>
          )
        ),
      )}
    </li>
  );
}

/**
 * Stage talk (Complete view, HSA-568): its own section, apart from the setlist line. Each talk is
 * one or more quotes in the page's body text (direction C, HSA-571), under a small grey label that ties it to
 * its song: "Before A", else "After A" (`talkLead`); then the interview in italics. A
 * conversation is one entry, a quote per turn, with its speakers named; a fragment sung in the
 * middle of it is a line in its place (`TalkFragment`). A talk shows its words as heard when they
 * are public, in curly quotes when no speaker is named, else its summary, always in full (no
 * "read all" control). Both go through the shared text renderer, so a link in them is a link.
 *
 * The Complete view shows only flagged talk (item 216, `shownTalk`). When it leaves talk out, one
 * line at the end links to the Verbose view (`moreHref`), also when no talk of the show is flagged.
 */
export function StageTalk({ entries, moreHref = null }: { entries: StageTalkEntry[]; moreHref?: string | null }) {
  if (entries.length === 0 && moreHref === null) return null;
  return (
    <section aria-labelledby="stage-talk">
      <SectionHeading id="stage-talk" look="band">
        {SHOW_SECTION_TITLES.stageTalk}
      </SectionHeading>
      {entries.length > 0 && (
        <ol role="list" className="flex flex-col gap-3.5">
          {entries.map((entry) => (
            <TalkItem key={entry.id} entry={entry} />
          ))}
        </ol>
      )}
      {moreHref !== null && (
        <p data-more-talk="" className={`text-small text-body ${entries.length > 0 ? "mt-3.5" : ""}`.trim()}>
          {MORE_TALK_WORDS.before}{" "}
          <Link href={moreHref} className="underline">
            {MORE_TALK_WORDS.link}
          </Link>
          {MORE_TALK_WORDS.after}
        </p>
      )}
    </section>
  );
}
