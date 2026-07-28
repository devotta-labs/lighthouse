import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { join } from "node:path"
import test from "node:test"

import {
  loadDataset,
  packageDir,
  type HarborDataset,
  validateDataset,
} from "./dataset.ts"

const postParityKeys = [
  "DHIS2-21823",
  "DHIS2-21851",
  "DHIS2-21821",
  "DHIS2-21869",
  "DHIS2-21854",
]

test("preserves the nine legacy cases before the five post-parity additions", async () => {
  const [harbor, legacy] = await Promise.all([
    loadDataset(),
    readFile(
      join(packageDir, "../triage-agent/evals/dataset.json"),
      "utf8"
    ).then((source) => JSON.parse(source) as HarborDataset),
  ])

  assert.deepEqual(validateDataset(harbor), [])
  assert.equal(legacy.cases.length, 9)
  assert.deepEqual(harbor.cases.slice(0, legacy.cases.length), legacy.cases)
  assert.deepEqual(
    harbor.cases.slice(legacy.cases.length).map((entry) => entry.jiraKey),
    postParityKeys
  )
})
