import { config } from "dotenv";
import { assertTestDatabase } from "../support/assert-test-database";

// Database tests read .env.test, never .env. A value already in the environment (CI) wins.
config({ path: ".env.test", quiet: true });

// Most database tests apply as an agent, so the setting is on here; a test of the setting changes it.
process.env.AGENT_SELF_APPLY = "true";

assertTestDatabase(process.env.DATABASE_URL);
