/** The event that opens the show editor's group holding an element: `revealInGroup` sends it. */
export const GROUP_OPEN_EVENT = "record-group-open";

/**
 * Open the show editor's group that holds an element (HSA-517), so a jump to it (the cite form of
 * the whole record, a problem) finds it on screen. An element outside a group, such as one in an
 * open card (HSA-527), is left as it is.
 */
export function revealInGroup(element: Element | null) {
  element?.closest("[data-record-group]")?.dispatchEvent(new Event(GROUP_OPEN_EVENT));
}
