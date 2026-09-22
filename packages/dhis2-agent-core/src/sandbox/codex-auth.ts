import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";
import { provisionCodexAuth } from "@workspace/agent-runtime";

export const createCodexAuthSandboxConfig = (
  codexAuthJson?: string,
  overwrite = false
): HarnessAgentSandboxConfig => {
  if (!codexAuthJson) {
    return {};
  }

  return {
    onSession: ({ session, abortSignal }) =>
      provisionCodexAuth({
        abortSignal,
        authJson: codexAuthJson,
        overwrite,
        session,
      }),
  };
};
