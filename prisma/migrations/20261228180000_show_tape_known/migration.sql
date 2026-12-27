-- HSA-646: "A tape is known to exist" on a show's entry for "Tapes we're looking for". Additive:
-- one column with a default, so every stored entry starts unmarked and no page changes.
ALTER TABLE "show_tape_wants" ADD COLUMN "tapeKnown" BOOLEAN NOT NULL DEFAULT false;
