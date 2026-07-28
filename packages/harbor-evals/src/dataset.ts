import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

import type { DatasetCase } from "@workspace/triage-agent/evals/comparison"

export type HarborDatasetCase = DatasetCase & {
  jiraUrl: string
  components: string[]
  whySelected: string
  groundTruth: {
    author: string
    date: string
    quote: string
  }
}

export type HarborDataset = {
  conventions: {
    versionsUnderTest: string[]
    notes: string[]
  }
  cases: HarborDatasetCase[]
}

export const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..")

export async function loadDataset(
  path = join(packageDir, "dataset.json")
): Promise<HarborDataset> {
  return JSON.parse(await readFile(path, "utf8")) as HarborDataset
}

export function validateDataset(dataset: HarborDataset): string[] {
  const errors: string[] = []
  const keys = new Set<string>()
  for (const entry of dataset.cases) {
    if (!/^DHIS2-\d+$/.test(entry.jiraKey)) {
      errors.push(`${entry.jiraKey}: invalid Jira key`)
    }
    if (keys.has(entry.jiraKey)) {
      errors.push(`${entry.jiraKey}: duplicate Jira key`)
    }
    keys.add(entry.jiraKey)
    if (
      entry.jiraUrl !== `https://dhis2.atlassian.net/browse/${entry.jiraKey}`
    ) {
      errors.push(`${entry.jiraKey}: Jira URL does not match key`)
    }
    if (entry.expectedResult.checks.length !== 4) {
      errors.push(`${entry.jiraKey}: expected exactly four version checks`)
    }
    for (const line of ["2.44", "2.43", "2.42", "2.41"]) {
      const matching = entry.expectedResult.checks.filter((check) =>
        check.dhis2Version.startsWith(line)
      )
      if (matching.length !== 1) {
        errors.push(
          `${entry.jiraKey}: expected one ${line} check, got ${matching.length}`
        )
      }
    }
    if (!entry.groundTruth.author || !entry.groundTruth.date) {
      errors.push(`${entry.jiraKey}: missing ground-truth provenance`)
    }
  }
  return errors
}
