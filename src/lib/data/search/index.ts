// The search module (HSA-303; the design's module 2.16): one name rule (`matchNames`), the date
// forms readers type (`parseDate`), `suggest` for the header box and `find` for the results page.
// The public search, the admin pickers, the setlist's title field and the MCP search tool all
// match names here; no other file folds or compares a name to a typed text. `adminSearch` is the
// admin top bar's box (HSA-526).
export * from "./admin";
export * from "./dates";
export * from "./find";
export * from "./fold";
export * from "./names";
export * from "./shows";
export * from "./suggest";
