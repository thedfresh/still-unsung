# Recordings data

`fetch-items.ts` builds the private recordings data file (HSA-213, data-model item 155). The import
reads that file and creates the recordings (HSA-465). Run the script by hand, never in CI.

## Run it

1. Set two values in `.env`:
   - `RECORDINGS_FILE`: the data file. Use the private planning repository's
     `data/recordings/archive-items.json`.
   - `RECORDINGS_CACHE_DIR`: a folder for the cached responses, outside every repository.
   - `RECORDINGS_CORRECTIONS_FILE` (optional): the user's corrections and exclusions. Use the
     private planning repository's `data/recordings/corrections.json`.
2. Run `npm run recordings:fetch`.
3. Commit the data file in the private repository. Never commit it here.

## What it does

- It lists every item in the Live Music Archive's `RobertHunter` and `Dinosaurs` collections (one
  search each). Each entry records its `collection`, so the import can pick the band's show on a
  date with shows of both bands. Copies are never paired across collections.
- It reads each item's archive metadata, and Relisten's view of each source. Relisten has no
  Dinosaurs, so those items take every value from the archive.
- It caches every response and makes at most one request a second. A rerun fetches only the
  collection's list again (it still grows) and the items it has not seen. Delete the cache folder
  to fetch everything again.
- It writes one entry per item, sorted by date and identifier. The shape is `ArchiveItemEntry` in
  `archive-items.ts`.

## Where each value comes from

- **Source, taper, transferrer:** Relisten first, then the archive's metadata. Relisten's only
  upstream is the archive, so the two agree except for tidying. The site shows the source only, so
  the file has no lineage; the script reads the lineage only to find the type and the pairs.
- **Type:** the item's name, then its source and lineage text, then Relisten's soundboard flag.
- **shn ID:** the part of the item's name that is only digits, not a sample rate such as 2496
  (`rh1978-09-29.98438.sbd.flac24` gives 98438), without leading zeros. Neither the archive's
  metadata nor Relisten has a field for it. The number names an etree source record, not a show
  (checked by hand on db.etree.org, 2026-12-08); the 16-bit and 24-bit copies of one source carry
  their own, often consecutive, numbers. A few names give a wrong number; the corrections file
  holds the right ones.
- **Date:** the archive's date. Where the name has 00 or xx for a month or day, the archive's
  "01" there is filler and is dropped. A full name date that differs is kept as `nameDate`.
- **16-bit or 24-bit:** Relisten's FLAC type, then the item's name, then its file formats.
- **Pairs:** a 24-bit item is a copy of the 16-bit item on the same date and show of the night
  when exactly one 16-bit item matches it. A strong match is the same full lineage, or the same
  name stem (the name without its shn ID and FLAC tag) or consecutive shn IDs with running times
  within 2%. The same taper and running time counts only when no strong match exists. Other cases
  are listed for the user (`undecidedPairs`).

Credit Relisten and the Live Music Archive wherever this data shows.

## Corrections and exclusions

The corrections file maps an archive identifier to the values the user corrected (`Correction` in
`archive-items.ts`): `date`, `timeOfDay` (`early`, `late`, or `both` for an item that covers both shows of the
night), `shows` (the old IDs of the shows the item covers, such as `events:539`, for a night where
early and late cannot say which), `shnId`, `type`, `taper`, `source` (an empty string clears a confusing or
wrong source), a `note`, and `exclude: true`
to keep the item out of the import. It has the shape the check page exports, so an export is
merged in as it is. An excluded item goes to the file's `excluded` list with its note as the
reason. A correction for an identifier the archive does not have stops the run.
