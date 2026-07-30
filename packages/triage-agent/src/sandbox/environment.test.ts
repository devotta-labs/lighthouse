import assert from "node:assert/strict"
import test from "node:test"

import {
  Dhis2EnvironmentConfigurationError,
  dhis2SandboxEnvironment,
  resolveDhis2Environment,
} from "./environment.ts"

test("defaults to the image environment", () => {
  assert.equal(resolveDhis2Environment({}), "image")
  assert.equal(
    resolveDhis2Environment({ TRIAGE_DHIS2_ENVIRONMENT: "" }),
    "image"
  )
})

test("resolves a configured environment", () => {
  assert.equal(
    resolveDhis2Environment({ TRIAGE_DHIS2_ENVIRONMENT: " source " }),
    "source"
  )
})

test("rejects an unknown environment instead of falling back", () => {
  assert.throws(
    () => resolveDhis2Environment({ TRIAGE_DHIS2_ENVIRONMENT: "sources" }),
    Dhis2EnvironmentConfigurationError
  )
})

test("only the source environment needs build tooling in the sandbox", () => {
  assert.deepEqual(dhis2SandboxEnvironment("image"), {})
  assert.equal(dhis2SandboxEnvironment("source").JAVA_HOME, "/opt/java")
})
