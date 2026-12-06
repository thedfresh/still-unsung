import { ICON_ACTION_CLASS } from "./styles";

/** A trash icon, drawn: it deletes a record (a × takes a value off a line). */
export function TrashIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M2.5 4h11M6.5 4V2.5h3V4M4 4l.7 9.5h6.6L12 4M6.75 6.5v5M9.25 6.5v5" />
    </svg>
  );
}

/** A × icon, drawn: it takes something off a line (a singer, an act, a citation, a chosen place). */
export function CrossIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round">
      <path d="M4 4l8 8M12 4l-8 8" />
    </svg>
  );
}

export interface IconActionProps {
  /** "remove" (×) takes something off a line; "delete" (trash) deletes a record. */
  icon: "remove" | "delete";
  /** The full words: the button's accessible name and its tooltip, e.g. "Remove Jerry Garcia from the vocals". */
  words: string;
  onClick?: () => void;
  disabled?: boolean;
  /** Disabled, the button is described by this element: the words that say why it waits. */
  reasonId?: string;
  /** "submit" for a server form, e.g. the users page. */
  type?: "button" | "submit";
  className?: string;
}

/**
 * The one icon button for "Remove …", "Clear …" and "Delete …" in the admin (HSA-364). The icon
 * stands for the words, which stay the accessible name and the tooltip. The target is 28 px.
 * At 1280 px and wider it is muted at rest and at full strength on hover or focus, or while its
 * line (`group/row`) is hovered. Under 1280 px it is at full strength always.
 */
export function IconAction({ icon, words, onClick, disabled = false, reasonId, type = "button", className = "" }: IconActionProps) {
  return (
    <button type={type} disabled={disabled} aria-describedby={reasonId} className={`${ICON_ACTION_CLASS} ${className}`.trim()} aria-label={words} title={words} onClick={onClick}>
      {icon === "delete" ? <TrashIcon /> : <CrossIcon />}
    </button>
  );
}
