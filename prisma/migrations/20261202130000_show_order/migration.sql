-- HSA-270: the one show order, and the SQL form of the one name sort. The app reads them only
-- through `src/lib/data/order/`: the Prisma view model `ShowOrder` (`show_order`) and, in raw
-- SQL, `joinShowOrder` and `nameSortSql`.
--
-- The show order gives every show an ordinal: 1 for the first show, in this order:
--   1. the date: a show with no year first; then by year; a year-only show first among the shows
--      of its year; a month-only show first among the shows of its month;
--   2. on one date (or one partial date): the stored order on the date (`orderOnDate`) first,
--      a show without it after the shows with it;
--   3. the start time (`scheduledTime`); a show with a start time before a show without;
--   4. the label: no label, then "Early", then "Late", then any other label;
--   5. the number at the end of the slug (`1961-07-xx-2`); a slug without one first;
--   6. the ID.
-- The ordinal is internal: it is never shown and never stored. It changes when a show is added.
--
-- Speed: the window runs over every show (a few thousand rows at most). Raw SQL joins the view
-- once per query; a Prisma read uses it in `orderBy`, never in a per-row `select`.
CREATE VIEW show_order AS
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
        WHEN 'early' THEN 1
        WHEN 'late' THEN 2
        ELSE 3
      END,
      substring(s.slug FROM '^[0-9]{4}-(?:[0-9]{2}|xx)-(?:[0-9]{2}|xx)-([0-9]{1,6})$')::int ASC NULLS FIRST,
      s.id
  ))::int AS ordinal
FROM shows s;

-- The sort form of a name, the same rule as `sortName` (`src/lib/order/names.ts`): lower case,
-- without leading punctuation, without a leading "The", "A" or "An". A name that is only an
-- article or only punctuation keeps it. `tests/db/show-order.test.ts` checks that both agree.
CREATE FUNCTION sort_name(name text) RETURNS text
LANGUAGE plpgsql IMMUTABLE PARALLEL SAFE AS $$
DECLARE
  plain text := lower(regexp_replace(COALESCE(name, ''), '^\s+|\s+$', '', 'g'));
  unpunctuated text := regexp_replace(plain, '^[^[:alnum:]]+', '');
  base text := CASE WHEN unpunctuated = '' THEN plain ELSE unpunctuated END;
  stripped text := regexp_replace(regexp_replace(base, '^(the|an|a)\s+', ''), '^[^[:alnum:]]+', '');
BEGIN
  RETURN CASE WHEN stripped = '' THEN base ELSE stripped END;
END;
$$;
