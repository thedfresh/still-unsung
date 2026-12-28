import { reportBrowserErrorsLazily } from "@/lib/reporting/lazy-browser";

// Report uncaught errors of the browser. The reporter loads on the first error, and only when the server has a key (HSA-27).
reportBrowserErrorsLazily();
