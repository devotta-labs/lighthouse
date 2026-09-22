import type { Dhis2Attachment } from "@workspace/dhis2-agent-core";
import { createDhis2SandboxConfig as createSharedDhis2SandboxConfig } from "@workspace/dhis2-agent-core";

import { provisionTriageResultSchema } from "./triage-result-schema.ts";

export type TriageAttachment = Dhis2Attachment;

export const createDhis2SandboxConfig = (
  options: Parameters<typeof createSharedDhis2SandboxConfig>[0] = {}
): ReturnType<typeof createSharedDhis2SandboxConfig> => {
  const config = createSharedDhis2SandboxConfig(options);

  return {
    ...config,
    onSession: async (sessionOptions) => {
      await config.onSession?.(sessionOptions);
      await provisionTriageResultSchema(sessionOptions);
    },
  };
};
