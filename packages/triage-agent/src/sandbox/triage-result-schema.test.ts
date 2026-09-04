import assert from "node:assert/strict";
import test from "node:test";

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

import { TRIAGE_INSTRUCTIONS } from "../agent/prompt.ts";
import {
  TRIAGE_RESULT_JSON_SCHEMA,
  TRIAGE_RESULT_JSON_SCHEMA_PATH,
} from "../agent/result-schema.ts";
import { provisionTriageResultSchema } from "./triage-result-schema.ts";

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

test("provisions the exact triage result schema referenced by the prompt", async () => {
  const writes: Array<{ content: string; path: string }> = [];
  const session = {
    async writeTextFile({ content, path }: { content: string; path: string }) {
      writes.push({ content, path });
    },
  } as unknown as SandboxSession;

  await provisionTriageResultSchema({
    session,
    sessionWorkDir: "/workspace",
  });

  assert.deepEqual(writes, [
    {
      content: TRIAGE_RESULT_JSON_SCHEMA,
      path: TRIAGE_RESULT_JSON_SCHEMA_PATH,
    },
  ]);
  assert.equal(
    TRIAGE_INSTRUCTIONS.includes(TRIAGE_RESULT_JSON_SCHEMA_PATH),
    true
  );
});

test("generated JSON Schema exposes the host-side result contract", () => {
  const schema = JSON.parse(TRIAGE_RESULT_JSON_SCHEMA) as {
    additionalProperties?: boolean;
    properties?: {
      checks?: {
        items?: {
          properties?: { verdict?: { enum?: string[] } };
          required?: string[];
        };
      };
      overallVerdict?: { enum?: string[] };
    };
    required?: string[];
  };

  assert.equal(schema.additionalProperties, false);
  assert.deepEqual(schema.required, ["overallVerdict", "summary", "checks"]);
  assert.deepEqual(schema.properties?.overallVerdict?.enum, [
    "reproduced",
    "notReproducible",
    "needsHuman",
  ]);
  assert.deepEqual(schema.properties?.checks?.items?.required, [
    "dhis2Version",
    "apps",
    "verdict",
    "details",
  ]);
  assert.deepEqual(
    schema.properties?.checks?.items?.properties?.verdict?.enum,
    ["reproduced", "notReproduced", "skipped"]
  );
});
