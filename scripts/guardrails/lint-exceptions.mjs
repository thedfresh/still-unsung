// Today's exceptions to the guardrail lint rules (see lint-config.mjs). Delete-only: when a file
// no longer breaks the rule, delete its entry. Each entry has a one-line reason.
export const EXCEPTIONS = {
  visibility: [
    "src/app/admin/save-action.ts", // the changeset's own "listed in recent changes" mark, not a record's
    "src/components/admin/show-editor/notes-section.tsx", // the editor sets a note's public flag
    "src/components/admin/show-review/parts.tsx", // the admin review marks a private note
    "src/lib/changes/labels.ts", // the admin readout marks a private note in its label
    "src/lib/changes/preview-format.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/changes/readout.ts", // the admin readout words a stored public flag
    "src/lib/data/changes/admin-save.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/data/changes/apply.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/data/changes/list.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/data/changes/preview.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/data/changes/rows.ts", // the save reads the stored flag as a field of the row
    "src/lib/data/changes/undo.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/data/changes/write-edits.ts", // the one writer stores the flag on the entities row
    "src/lib/data/records.ts", // the agent's get_record returns the stored flag as a field
    "src/lib/data/shows/edit.ts", // the show editor reads a note's and a show's stored flag
    "src/lib/data/shows/list.ts", // the admin show list links the public page of a public show
    "src/lib/data/shows/review-map.ts", // the admin review reads a note's stored flag
    "src/lib/data/shows/review-types.ts", // the admin review's type of a note's stored flag
    "src/lib/mcp/server.ts", // the changeset's own "listed in recent changes" mark
    "src/lib/shows/draft-changes.ts", // the show draft words a note's flag as Public or Private
    "src/lib/shows/draft-ops.ts", // the show draft sets a note's flag
    "src/lib/shows/draft.ts", // the show draft holds a note's flag
    "src/lib/shows/edit-types.ts", // the show editor's type of a note's flag
    "src/lib/validation/content.ts", // the edit checks declare the flag as a field of every record
  ],
  stats: [],
  showStatus: [
    "src/components/admin/show-editor/show-fields-form.tsx", // the editor's choice list of statuses
    "src/lib/data/public/show-list.ts", // a show card's notice for a show not confirmed to take place
    "src/lib/data/public/show.ts", // the show page's notice for a show not confirmed to take place
    "src/lib/data/shows/review.ts", // the admin review's line for a show not confirmed to take place
  ],
  extent: [
    "src/components/admin/show-editor/segment-fields.tsx", // the editor's choice list of extents
    "src/lib/data/public/show-types.ts", // the type of the extent value on a public row
    "src/lib/shows/draft-segments.ts", // the show draft leaves out the default extent
    "src/lib/shows/edit-edits.ts", // a new segment starts complete; a spoken one is always complete
    "src/lib/shows/setlist-row.ts", // the editor's row chip for an extent other than complete
    "src/lib/shows/setlist.ts", // the public setlist's words for a partial, fragment or aborted row
    "src/lib/shows/test-objects.ts", // test rows for the unit tests
  ],
  dateParts: [],
  rawSql: [
    "src/lib/data/health.ts", // the health check's `SELECT 1`, no data rule
    "src/lib/data/public/band-queries.ts", // the band list's show counts, one grouped query
  ],
  folderBoundaries: [
    // A record page reuses a part that sits in another type's files. Each goes when the part moves to a shared folder.
    "src/components/ui/person/person-list-view -> src/lib/data/public/band-types", // the person types sit in the band types file
    "src/components/ui/person/person-sections -> src/lib/data/public/band-types", // the person types sit in the band types file
    "src/lib/data/public/band -> src/lib/data/public/show-more", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/band -> src/lib/data/public/show-more-queries", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/band -> src/lib/data/public/show-queries", // the shared read of a record's public notes
    "src/lib/data/public/band -> src/lib/data/public/work", // the shared outside links, and dateOf
    "src/lib/data/public/band -> src/lib/data/public/work-queries", // the shared outside links
    "src/lib/data/public/band-types -> src/lib/data/public/show-types", // shared types: notes, mentions, dates, certainty
    "src/lib/data/public/band-types -> src/lib/data/public/work-types", // shared types: outside links, show labels
    "src/lib/data/public/person -> src/lib/data/public/band-queries", // a person's bands, read by the band queries
    "src/lib/data/public/person -> src/lib/data/public/band-types", // the person types sit in the band types file
    "src/lib/data/public/person -> src/lib/data/public/show-more", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/person -> src/lib/data/public/show-more-queries", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/person -> src/lib/data/public/show-queries", // the shared read of a record's public notes
    "src/lib/data/public/person -> src/lib/data/public/show-types", // shared types: notes, mentions, dates, certainty
    "src/lib/data/public/person -> src/lib/data/public/work", // the shared outside links
    "src/lib/data/public/person -> src/lib/data/public/work-queries", // the shared outside links
    "src/lib/data/public/person-list -> src/lib/data/public/band-queries", // a person's bands, read by the band queries
    "src/lib/data/public/person-list -> src/lib/data/public/band-types", // the person types sit in the band types file
    "src/lib/data/public/place -> src/lib/data/public/show-more", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/place -> src/lib/data/public/show-more-queries", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/place -> src/lib/data/public/show-queries", // the shared read of a record's public notes
    "src/lib/data/public/place -> src/lib/data/public/work", // the shared outside links
    "src/lib/data/public/place -> src/lib/data/public/work-queries", // the shared outside links
    "src/lib/data/public/place -> src/lib/data/public/work-types", // shared types: outside links, show labels
    "src/lib/data/public/place-types -> src/lib/data/public/show-types", // shared types: notes, mentions, dates, certainty
    "src/lib/data/public/place-types -> src/lib/data/public/work-types", // shared types: outside links, show labels
    "src/lib/data/public/work -> src/lib/data/public/show-more", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/work -> src/lib/data/public/show-more-queries", // the shared foot sections: mentions and "written about in"
    "src/lib/data/public/work -> src/lib/data/public/show-queries", // the shared read of a record's public notes
    "src/lib/data/public/work -> src/lib/data/public/show-types", // shared types: notes, mentions, dates, certainty
    "src/lib/data/public/work-types -> src/lib/data/public/show-types", // shared types: notes, mentions, dates, certainty
  ],
};
