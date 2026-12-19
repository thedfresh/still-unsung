// Folders and exceptions for the guardrail lint rules (lint-rules.mjs, docs/CONVENTIONS.md).
//
// Owners are the foundation folders that the foundations work (HSA-267) builds. An owner folder
// may not exist yet: then every use is an exception until its ticket builds it.
//
// Exceptions are today's files, each with its reason (lint-exceptions.mjs). A ticket that moves a
// use into its owner folder deletes the file's entry there. Never add an entry: move the code
// instead.
import { EXCEPTIONS } from "./lint-exceptions.mjs";

const COUNTING = ["src/lib/counting/", "src/lib/data/counting/"];
const WORDS = ["src/lib/data/wording/"];
const ORDER = ["src/lib/order/", "src/lib/data/order/"];

/** Options for guardrails/rule-identifiers. */
export const RULE_IDENTIFIERS = {
  groups: [
    {
      rule: "visibility (is this record public?)",
      identifiers: ["isPublic"],
      owners: ["src/lib/visibility/", "src/lib/data/visibility/"],
      exceptions: EXCEPTIONS.visibility,
    },
    {
      rule: "counting (which shows and plays count)",
      identifiers: ["includeInStats"],
      owners: COUNTING,
      exceptions: EXCEPTIONS.stats,
    },
    {
      // UNKNOWN is left out: other lists use the same value.
      rule: "counting and wording (show status)",
      literals: ["TOOK_PLACE", "CANCELED", "SPURIOUS"],
      enums: ["ShowStatus"],
      owners: [...COUNTING, ...WORDS],
      exceptions: EXCEPTIONS.showStatus,
    },
    {
      rule: "counting and wording (extent)",
      literals: ["COMPLETE", "PARTIAL", "FRAGMENT", "ABORTED"],
      enums: ["Extent"],
      owners: [...COUNTING, ...WORDS],
      exceptions: EXCEPTIONS.extent,
    },
    {
      rule: "order (show order and date ranges)",
      dateFields: ["dateYear", "dateMonth", "dateDay"],
      owners: ORDER,
      exceptions: EXCEPTIONS.dateParts,
    },
    {
      rule: "order (the name sort: compareNames, sortByName)",
      identifiers: ["localeCompare"],
      owners: ORDER,
    },
    {
      rule: "order (the name sort: compareNames, sortByName)",
      sortFields: ["name", "title", "displayName"],
      owners: ORDER,
    },
  ],
};

/** Options for guardrails/raw-sql. */
export const RAW_SQL = {
  owners: ["src/lib/data/counting/", "src/lib/data/visibility/", "src/lib/data/order/", "src/lib/data/search/", "src/lib/data/cards/", "src/lib/data/shows/edit-history.ts"],
  exceptions: EXCEPTIONS.rawSql,
};

/** Options for guardrails/folder-boundaries: "importing file -> imported file", no extensions. */
export const FOLDER_BOUNDARIES = {
  exceptions: EXCEPTIONS.folderBoundaries,
};
