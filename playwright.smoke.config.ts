import { defineConfig, devices } from "@playwright/test";

// The smoke tests run against a deployed site after a deploy (docs/TESTING.md). They only read:
// no sign-in, no write, no database address. They never start a server of their own.
const baseURL = process.env.SMOKE_BASE_URL;
if (!baseURL) throw new Error("SMOKE_BASE_URL is not set. The smoke tests need the address of a deployed site.");

// A site behind a password (new prod before cutover) gets the password from the environment.
const username = process.env.SMOKE_BASIC_AUTH_USER;
const password = process.env.SMOKE_BASIC_AUTH_PASSWORD;

export default defineConfig({
  testDir: "./tests/smoke",
  fullyParallel: false,
  workers: 1,
  forbidOnly: true,
  retries: 1,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL,
    httpCredentials: username && password ? { username, password } : undefined,
    trace: "off",
  },
  projects: [{ name: "desktop", use: { ...devices["Desktop Chrome"] } }],
});
