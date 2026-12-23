/**
 * The agent import rules live in one private guide page (HSA-168, data-model item 115). The
 * rules are policy, so the text is in the database and never in this repository.
 */
export const IMPORT_RULES_SLUG = "agent-import-rules";
export const IMPORT_RULES_TITLE = "Agent import rules";
export const IMPORT_RULES_PLACEHOLDER = "Placeholder. The curator loads the real import rules through the MCP tools.";

/** When an agent may apply its own preview. The preview and apply tools all send this one text. */
export const AGENT_APPLY_RULE =
  "Apply a preview yourself only when it carries out something the user agreed to in this session, then give the user the change's link and a one-line summary. Show the user the preview and wait for a yes before a delete, a change to a record with an old ID, any judgment call of your own, and wherever the import rules ask for the user's yes or approval. With no user present, never apply.";

/** Sent to every MCP client at connect time. It is fixed text: the rules are read on request. */
export const MCP_INSTRUCTIONS = [
  "Before any import or grooming, call `get_import_rules` and follow them. Then use `preview_changes` and `apply_changes` to write.",
  "Lyric grooming (HSA-368): read the work with `get_lyrics` first, and a row's lyrics with `get_record` on its show. Then preview, and apply as the tools say. A word change is a variant from the first show where it is heard: make the variant on the version and tick it on that row; later rows tick the same variant. A rendition is only for what cannot be a variant of the words: a flubbed line, a spoken aside. When a rendition's word change turns out to recur, make it a variant with `preview_action` `rendition_to_variant`: the rendition goes in the same change. Before you delete, move or renumber a passage, variant or version, read the rows that use it with `lyric_uses`.",
].join("\n\n");
