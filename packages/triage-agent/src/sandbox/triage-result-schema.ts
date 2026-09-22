import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

import {
  TRIAGE_RESULT_JSON_SCHEMA,
  TRIAGE_RESULT_JSON_SCHEMA_PATH,
} from "../agent/result-schema.ts";

type SandboxSessionOptions = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0];

export const provisionTriageResultSchema = async ({
  session,
  abortSignal,
}: Omit<SandboxSessionOptions, "session"> & {
  session: Pick<SandboxSessionOptions["session"], "writeTextFile">;
}): Promise<void> => {
  await session.writeTextFile({
    abortSignal,
    content: TRIAGE_RESULT_JSON_SCHEMA,
    path: TRIAGE_RESULT_JSON_SCHEMA_PATH,
  });
};
