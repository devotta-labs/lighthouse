import assert from "node:assert/strict"
import test from "node:test"

import { evaluateSkillInvocations, extractInvokedSkills } from "../skills.ts"

const expectation = { required: ["using-the-capture-app"] }

function uiMessages(...calls: Array<{ tool: string; input: unknown }>) {
  return calls.map((call, index) => ({
    id: String(index),
    role: "assistant",
    parts: [
      {
        type: `tool-${call.tool}`,
        state: "output-available",
        input: call.input,
        output: { exitCode: 0, stdout: "" },
      },
    ],
  }))
}

function legacyMessages(...calls: Array<{ tool: string; input: unknown }>) {
  return calls.map((call) => ({
    type: "tool-call",
    tool: call.tool,
    input: call.input,
  }))
}

test("passes when the skill is activated with the Skill tool", () => {
  const comparison = evaluateSkillInvocations(
    expectation,
    uiMessages(
      { tool: "Skill", input: { skill: "using-the-capture-app" } },
      { tool: "bash", input: { command: "agent-browser open http://x/apps" } }
    )
  )

  assert.equal(comparison.hardMismatches, 0)
  assert.match(comparison.rows.join("\n"), /invoked ✓/)
})

test("fails when only another skill is activated", () => {
  const comparison = evaluateSkillInvocations(
    expectation,
    uiMessages({ tool: "Skill", input: { skill: "agent-browser" } })
  )

  assert.equal(comparison.hardMismatches, 1)
  assert.match(comparison.rows.join("\n"), /never invoked ✗/)
})

test("accepts reading the skill file instead of activating it", () => {
  const fromBash = evaluateSkillInvocations(
    expectation,
    uiMessages({
      tool: "bash",
      input: {
        command: "cat ~/.claude/skills/using-the-capture-app/SKILL.md",
      },
    })
  )
  const fromRead = evaluateSkillInvocations(
    expectation,
    uiMessages({
      tool: "read",
      input: {
        file_path: "/root/.claude/skills/using-the-capture-app/SKILL.md",
      },
    })
  )

  assert.equal(fromBash.hardMismatches, 0)
  assert.equal(fromRead.hardMismatches, 0)
})

test("reads the legacy transcript format", () => {
  const invoked = extractInvokedSkills(
    legacyMessages({ tool: "Skill", input: { skill: "using-the-capture-app" } })
  )

  assert.ok(invoked.has("using-the-capture-app"))
})
