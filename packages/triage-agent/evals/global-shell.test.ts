import assert from "node:assert/strict"
import test from "node:test"

import { evaluateGlobalShellProcess } from "./global-shell.ts"

const expectation = {
  modernVersions: ["2.42"],
  legacyVersions: ["2.41"],
}

function transcript(...commands: string[]) {
  return commands.map((command, index) => ({
    id: String(index),
    role: "assistant",
    parts: [
      {
        type: "tool-bash",
        state: "output-available",
        input: { command },
        output: { exitCode: 0, stdout: "" },
      },
    ],
  }))
}

test("passes when the app iframe is discovered and selected", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12",
      'agent-browser find role button --name "New" click'
    )
  )

  assert.equal(comparison.hardMismatches, 0)
})

test("fails when redirect=false bypasses the shell", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/api/apps/capture/index.html?redirect=false"'
    )
  )

  assert.ok(comparison.hardMismatches > 0)
  assert.match(comparison.rows.join("\n"), /redirect=false used/)
})

test("fails when app interaction happens before selecting the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      'agent-browser find role button --name "New" click'
    )
  )

  assert.ok(comparison.hardMismatches > 0)
  assert.match(comparison.rows.join("\n"), /before selecting the app iframe/)
})

test("allows a read-only find before selecting the iframe", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      'agent-browser find role heading text --name "Software Factory"',
      "agent-browser frame @e12"
    )
  )

  assert.equal(comparison.hardMismatches, 0)
})

test("does not require iframe selection for 2.41", () => {
  const comparison = evaluateGlobalShellProcess(
    expectation,
    transcript(
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.41|' .env",
      'agent-browser open "http://localhost:8080/dhis-web-capture/index.html"',
      'agent-browser find role button --name "New" click',
      "sed -i 's|DHIS2_IMAGE=.*|DHIS2_IMAGE=dhis2/core:2.42|' .env",
      'agent-browser open "http://localhost:8080/apps/capture"',
      "agent-browser snapshot -i",
      "agent-browser frame @e12"
    )
  )

  assert.equal(comparison.hardMismatches, 0)
  assert.match(comparison.rows.join("\n"), /2\.41: exempt/)
})
