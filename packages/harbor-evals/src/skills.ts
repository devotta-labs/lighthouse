import type { SkillExpectation } from "./expectation.ts";
import type { ProcessComparison } from "./global-shell.ts";
import { parseToolCalls } from "./transcript.ts";

export type { SkillExpectation } from "./expectation.ts";

export const extractInvokedSkills = (transcript: unknown[]): Set<string> => {
  const invoked = new Set<string>();

  for (const call of parseToolCalls(transcript)) {
    const { input } = call;

    if (!input) {
      continue;
    }

    if (call.name === "Skill" && input.skill !== undefined) {
      invoked.add(input.skill);
      continue;
    }

    for (const path of [input.command, input.file_path, input.path]) {
      if (path === undefined) {
        continue;
      }

      for (const match of path.matchAll(
        /skills\/(?<name>[a-z0-9-]+)\/SKILL\.md\b/giu
      )) {
        const [, name] = match;

        if (name) {
          invoked.add(name);
        }
      }
    }
  }

  return invoked;
};

export const evaluateSkillInvocations = (
  expectation: SkillExpectation,
  transcript: unknown[]
): ProcessComparison => {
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
};
