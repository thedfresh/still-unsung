import { REMOVE_BUTTON_CLASS } from "./styles";

/** A trash icon, drawn: it deletes a record (a × removes a value from a line). */
export function TrashIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.75 6.5v5M9.25 6.5v5" />
    </svg>
  );
}

/**
 * A trash button that deletes a record. The full words are its accessible name and its tooltip.
 * Disabled, it is described by `reasonId`: the words that say why it waits.
 */
export function IconDelete({ words, disabled, onClick, reasonId, className = "" }: { words: string; disabled: boolean; onClick: () => void; reasonId?: string; className?: string }) {
  return (
    <button type="button" disabled={disabled} aria-describedby={reasonId} className={`${REMOVE_BUTTON_CLASS} ${className}`.trim()} aria-label={words} title={words} onClick={onClick}>
      <TrashIcon />
    </button>
  );
}
