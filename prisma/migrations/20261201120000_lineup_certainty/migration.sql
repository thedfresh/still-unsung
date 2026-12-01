-- Item 129 (HSA-211): how sure we are a person played in a lineup. Additive.
ALTER TABLE "lineup_entries" ADD COLUMN "certainty" "Certainty" NOT NULL DEFAULT 'CONFIRMED';
