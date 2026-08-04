import type { ProcessComparison } from "./global-shell.ts";

type JsonRecord = Record<string, unknown>;

export interface SkillExpectation {
  required: string[];
}

function record(value: unknown): JsonRecord | undefined {
  return typeof value === "object" && value !== null
    ? (value as JsonRecord)
    : undefined;
}

function toolName(part: JsonRecord): string | undefined {
  if (typeof part.tool === "string") {
    return part.tool;
  }
  if (typeof part.toolName === "string") {
    return part.toolName;
  }
  return typeof part.type === "string" && part.type.startsWith("tool-")
    ? part.type.slice("tool-".length)
    : undefined;
}

function toolCalls(transcript: unknown[]): JsonRecord[] {
  const calls: JsonRecord[] = [];

  for (const entry of transcript) {
    const item = record(entry);
    if (!item) {
      continue;
    }

    if (item.type === "tool-call") {
      calls.push(item);
    }

    if (!Array.isArray(item.parts)) {
      continue;
    }
    for (const rawPart of item.parts) {
      const part = record(rawPart);
      if (part && toolName(part)) {
        calls.push(part);
      }
    }
  }

  return calls;
}

export function extractInvokedSkills(transcript: unknown[]): Set<string> {
  const invoked = new Set<string>();

  for (const call of toolCalls(transcript)) {
    const input = record(call.input);
    if (!input) {
      continue;
    }

    if (toolName(call) === "Skill" && typeof input.skill === "string") {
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
