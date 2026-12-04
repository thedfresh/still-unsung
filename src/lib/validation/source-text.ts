/**
 * The most characters a source's extracted text may hold (item 150). A draft keeps the text twice
 * (the stored copy and the edited copy), so twice this must fit `MAX_DRAFT_LENGTH` and the 1 MB
 * Server Action limit. The editor and the shared save's checks both read this one number.
 */
export const SOURCE_TEXT_MAX = 200_000;

/** The words of the refusal when the text is too long. */
export const SOURCE_TEXT_TOO_LONG = `The text is too long. The most is ${SOURCE_TEXT_MAX} characters.`;
