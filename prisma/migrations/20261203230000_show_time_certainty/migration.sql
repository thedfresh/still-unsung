-- A show's scheduled time has a certainty, like its date and its place (data-model item 95, as
-- amended). Before cutover: one step.
ALTER TABLE "shows" ADD COLUMN "scheduledTimeCertainty" "Certainty" NOT NULL DEFAULT 'CONFIRMED';

-- A show with a time label and no time gets the label's default time, marked possible. A time
-- already stored came from a source, so it stays confirmed.
UPDATE "shows"
SET "scheduledTime" = CASE lower(btrim("timeLabel"))
      WHEN 'afternoon' THEN TIME '14:00'
      WHEN 'early' THEN TIME '20:00'
      WHEN 'late' THEN TIME '22:00'
      WHEN 'midnight' THEN TIME '24:00'
    END,
    "scheduledTimeCertainty" = 'POSSIBLE'
WHERE "scheduledTime" IS NULL
  AND lower(btrim("timeLabel")) IN ('afternoon', 'early', 'late', 'midnight');

-- A "Midnight" label at 24:00 with no cited time is the label's default, not a sourced time.
UPDATE "shows" s
SET "scheduledTimeCertainty" = 'POSSIBLE'
WHERE lower(btrim(s."timeLabel")) = 'midnight'
  AND s."scheduledTime" = TIME '24:00'
  AND NOT EXISTS (SELECT 1 FROM "citations" c WHERE c."entityId" = s.id AND c.aspect = 'SHOW_TIME');
