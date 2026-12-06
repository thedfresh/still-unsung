-- A recording's length is a whole number of minutes from 1 to 100000 (HSA-360). The show editor
-- already refuses anything else; now the agent's path agrees. NOT VALID checks every new and
-- changed row and leaves the rows already stored alone.
ALTER TABLE "recordings" ADD CONSTRAINT "recordings_length_minutes_check" CHECK ("lengthMinutes" IS NULL OR ("lengthMinutes" >= 1 AND "lengthMinutes" <= 100000)) NOT VALID;
