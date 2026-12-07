// Helpers for the release workflow (.github/workflows/release.yml): the release name and the
// release note. Pure functions, so tests cover them (release-tools.test.ts).
//
//   node scripts/deploy/release-tools.mjs name <YYYY-MM-DD> < tags     print the name of the next release
//   node scripts/deploy/release-tools.mjs latest < tags                print the newest release tag
//   node scripts/deploy/release-tools.mjs notes < subjects             print the release note
//
// `tags` is one tag a line. `subjects` is the first-parent commit subjects since the last tag,
// one a line (git log --first-parent --format=%s).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const TAG_PATTERN = /^release-(\d{4}-\d{2}-\d{2})(?:\.(\d+))?$/;

/** The release number of a tag: the first one of a day is 1, then .2, .3 */
function parseTag(tag) {
  const match = TAG_PATTERN.exec(tag);
  if (!match) return null;
  return { date: match[1], n: match[2] ? Number(match[2]) : 1 };
}

/** Order of two release tags, oldest first. */
export function compareTags(a, b) {
  const left = parseTag(a);
  const right = parseTag(b);
  if (left.date !== right.date) return left.date < right.date ? -1 : 1;
  return left.n - right.n;
}

/** The newest release tag in the list, or null when there is none. Other tags are ignored. */
export function latestTag(tags) {
  const releases = tags.filter((tag) => parseTag(tag)).sort(compareTags);
  return releases.length > 0 ? releases[releases.length - 1] : null;
}

/** The name of the next release on `date`: release-DATE, then release-DATE.2, release-DATE.3 */
export function nextReleaseName(date, tags) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`Not a date (YYYY-MM-DD): ${date}`);
  const sameDay = tags.map(parseTag).filter((tag) => tag && tag.date === date);
  if (sameDay.length === 0) return `release-${date}`;
  const highest = Math.max(...sameDay.map((tag) => tag.n));
  return `release-${date}.${highest + 1}`;
}

/**
 * The release note: one line for each merged pull request. A subject looks like
 * "HSA-428: Title (#291)". A subject with no key still gets a line.
 */
export function releaseNotes(subjects, previousTag) {
  const lines = subjects
    .map((subject) => subject.trim())
    .filter((subject) => subject !== "")
    .map((subject) => `- ${subject}`);
  if (!previousTag) {
    if (lines.length === 0) return "First release; no merges found.\n";
    return `First release; the last 100 merges shown:\n\n${lines.join("\n")}\n`;
  }
  const since = `since ${previousTag}`;
  if (lines.length === 0) return `No pull requests merged ${since}.\n`;
  return `Pull requests merged ${since}:\n\n${lines.join("\n")}\n`;
}

function lines(text) {
  return text.split("\n").map((line) => line.trim()).filter((line) => line !== "");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, argument] = process.argv.slice(2);
  const input = lines(readFileSync(0, "utf8"));
  if (command === "name") console.log(nextReleaseName(argument, input));
  else if (command === "latest") console.log(latestTag(input) ?? "");
  else if (command === "notes") process.stdout.write(releaseNotes(input, argument));
  else {
    console.error("usage: release-tools.mjs name <date> | latest | notes [previous-tag]");
    process.exit(1);
  }
}
