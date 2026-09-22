import type { ServiceWorkerExpectation } from "./expectation.ts";
import type { ProcessComparison } from "./global-shell.ts";
import { extractShellActivities } from "./global-shell.ts";

export type { ServiceWorkerExpectation } from "./expectation.ts";

const UNREGISTER_PATTERN = /serviceWorker\s*\.\s*getRegistrations/u;

const CACHE_CLEAR_PATTERN = /caches\s*\.\s*(?:delete|keys)\s*\(/u;

export const evaluateServiceWorkerReset = (
  expectation: ServiceWorkerExpectation,
  transcript: unknown[]
): ProcessComparison => {
  const commands = extractShellActivities(transcript)
    .map((activity) => activity.command)
    .join("\n");

  const unregistered = UNREGISTER_PATTERN.test(commands);
  const clearedCaches = CACHE_CLEAR_PATTERN.test(commands);

  const rows = [
    `service workers unregistered: ${unregistered ? "yes ✓" : "never ✗"}`,
    `cache storage cleared: ${clearedCaches ? "yes ✓" : "never ✗"}`,
  ];

  const hardMismatches = expectation.required
    ? Number(!unregistered) + Number(!clearedCaches)
    : 0;

  return {
    hardChecks: expectation.required ? 2 : 0,
    hardMismatches,
    rows,
  };
};
