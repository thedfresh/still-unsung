import { REMOVE_BUTTON_CLASS } from "./styles";

/** A × button: the full words are its accessible name and its tooltip. */
export function IconRemove({ words, disabled, onClick, className = "" }: { words: string; disabled: boolean; onClick: () => void; className?: string }) {
  return (
    <button type="button" disabled={disabled} className={`${REMOVE_BUTTON_CLASS} ${className}`.trim()} aria-label={words} title={words} onClick={onClick}>
      <span aria-hidden="true">×</span>
    </button>
  );
}
