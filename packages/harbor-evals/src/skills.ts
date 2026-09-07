import type { SkillExpectation } from "./expectation.ts";
import { parseToolCalls } from "./transcript.ts";

export type { SkillExpectation } from "./expectation.ts";

import type { ProcessComparison } from "./global-shell.ts";

export function extractInvokedSkills(transcript: unknown[]): Set<string> {
  const invoked = new Set<string>();

  for (const call of parseToolCalls(transcript)) {
    const input = call.input;
    if (!input) {
      continue;
    }

    if (call.name === "Skill" && typeof input.skill === "string") {
      invoked.add(input.skill);
      continue;
    }

    for (const path of [input.command, input.file_path, input.path]) {
      if (typeof path !== "string") {
        continue;
      }
      for (const match of path.matchAll(
        /skills\/([a-z0-9-]+)\/SKILL\.md\b/gi
      )) {
        const name = match[1];
        if (name) {
          invoked.add(name);
        }
      }
    }
  }

  return invoked;
}

export function evaluateSkillInvocations(
  expectation: SkillExpectation,
  transcript: unknown[]
): ProcessComparison {
  const invoked = extractInvokedSkills(transcript);
  const rows: string[] = [];
  const hardChecks = expectation.required.length;
  let hardMismatches = 0;

  for (const skill of expectation.required) {
    const used = invoked.has(skill);
    if (!used) {
      hardMismatches += 1;
    }
    rows.push(`skill ${skill}: ${used ? "invoked ✓" : "never invoked ✗"}`);
  }

  return { hardChecks, hardMismatches, rows };
}
