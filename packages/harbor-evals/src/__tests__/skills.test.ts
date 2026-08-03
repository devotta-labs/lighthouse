import assert from "node:assert/strict";
import test from "node:test";

import { evaluateSkillInvocations, extractInvokedSkills } from "../skills.ts";

const expectation = { required: ["using-the-capture-app"] };

function uiMessages(...calls: Array<{ tool: string; input: unknown }>) {
  return calls.map((call, index) => ({
    id: String(index),
    parts: [
      {
        input: call.input,
        output: { exitCode: 0, stdout: "" },
        state: "output-available",
        type: `tool-${call.tool}`,
      },
    ],
    role: "assistant",
  }));
}

function legacyMessages(...calls: Array<{ tool: string; input: unknown }>) {
  return calls.map((call) => ({
    input: call.input,
    tool: call.tool,
    type: "tool-call",
  }));
}

test("passes when the skill is activated with the Skill tool", () => {
  const comparison = evaluateSkillInvocations(
    expectation,
    uiMessages(
      { input: { skill: "using-the-capture-app" }, tool: "Skill" },
      { input: { command: "agent-browser open http://x/apps" }, tool: "bash" }
    )
  );

  assert.equal(comparison.hardMismatches, 0);
  assert.match(comparison.rows.join("\n"), /invoked ✓/);
});

test("fails when only another skill is activated", () => {
  const comparison = evaluateSkillInvocations(
    expectation,
    uiMessages({ input: { skill: "agent-browser" }, tool: "Skill" })
  );

  assert.equal(comparison.hardMismatches, 1);
  assert.match(comparison.rows.join("\n"), /never invoked ✗/);
});

test("accepts reading the skill file instead of activating it", () => {
  const fromBash = evaluateSkillInvocations(
    expectation,
    uiMessages({
      input: {
        command: "cat ~/.claude/skills/using-the-capture-app/SKILL.md",
      },
      tool: "bash",
    })
  );
  const fromRead = evaluateSkillInvocations(
    expectation,
    uiMessages({
      input: {
        file_path: "/root/.claude/skills/using-the-capture-app/SKILL.md",
      },
      tool: "read",
    })
  );

  assert.equal(fromBash.hardMismatches, 0);
  assert.equal(fromRead.hardMismatches, 0);
});

test("reads the legacy transcript format", () => {
  const invoked = extractInvokedSkills(
    legacyMessages({ input: { skill: "using-the-capture-app" }, tool: "Skill" })
  );

  assert.ok(invoked.has("using-the-capture-app"));
});
