-- HSA-270: the time-label order puts "Afternoon" before "Early" (decided with the owner).
-- The order of the label: no label, then "Afternoon", then "Early", then "Late", then any other
-- label (today only "Midnight"). Only the label step of the view `show_order` changes. The rest
-- of the order is in `20261202130000_show_order`, which is already applied and stays as it is.
CREATE OR REPLACE VIEW show_order AS
SELECT s.id,
  (row_number() OVER (
    ORDER BY
      s."dateYear" ASC NULLS FIRST,
      s."dateMonth" ASC NULLS FIRST,
      s."dateDay" ASC NULLS FIRST,
      s."orderOnDate" ASC NULLS LAST,
      s."scheduledTime" ASC NULLS LAST,
      CASE lower(btrim(COALESCE(s."timeLabel", '')))
        WHEN '' THEN 0
        WHEN 'afternoon' THEN 1
        WHEN 'early' THEN 2
        WHEN 'late' THEN 3
        ELSE 4
      END,
      substring(s.slug FROM '^[0-9]{4}-(?:[0-9]{2}|xx)-(?:[0-9]{2}|xx)-([0-9]{1,6})$')::int ASC NULLS FIRST,
      s.id
  ))::int AS ordinal
FROM shows s;
