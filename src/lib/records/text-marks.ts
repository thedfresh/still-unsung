/**
 * The text edits of the page text toolbar (HSA-536): bold and italic round the selection, and a
 * text put in at the caret. Pure: the text and the selection in, the new text and selection out.
 */

export interface TextEdit {
  text: string;
  /** The selection after the edit: the marked words, or the caret after the inserted text. */
  start: number;
  end: number;
}

/** The Markdown mark of each style. */
export const MARKS = { bold: "**", italic: "_" } as const;

/**
 * Put a mark on each side of the selection. With no selection, two marks go in at the caret and
 * the caret stands between them, ready for the words.
 */
export function wrapSelection(text: string, start: number, end: number, mark: string): TextEdit {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  const next = `${text.slice(0, from)}${mark}${text.slice(from, to)}${mark}${text.slice(to)}`;
  return { text: next, start: from + mark.length, end: to + mark.length };
}

/** Put `insert` in place of the selection; the caret goes after it. */
export function insertAt(text: string, start: number, end: number, insert: string): TextEdit {
  const from = Math.max(0, Math.min(start, end, text.length));
  const to = Math.min(text.length, Math.max(start, end));
  const caret = from + insert.length;
  return { text: `${text.slice(0, from)}${insert}${text.slice(to)}`, start: caret, end: caret };
}
