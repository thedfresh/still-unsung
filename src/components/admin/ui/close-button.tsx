"use client";

/**
 * The one close button of every pop-up box in the admin (HSA-505): the cite popover, the flow
 * panels, the record panels, the modal, the drawers. It sits in the top-right corner of the box (the box is
 * `relative`), is a 44 px target, and reads "Close: <the box's title>". Escape closes the box too.
 * A menu is not a box: it closes on Escape or a choice and has no ×.
 */
export function CloseButton({ title, onClose, disabled = false }: { title: string; onClose: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={`Close: ${title}`}
      disabled={disabled}
      onClick={onClose}
      className="absolute right-1 top-1 z-10 inline-flex size-11 items-center justify-center rounded-control border-2 border-transparent text-xl leading-none text-ink hover:border-ink hover:bg-surface disabled:cursor-not-allowed disabled:opacity-60"
    >
      <span aria-hidden="true">×</span>
    </button>
  );
}

/** Room at the top of a box for the close button, so the first line never sits under it. */
export const BOX_TOP_CLASS = "relative pt-12";
