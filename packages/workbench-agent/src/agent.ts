import type { HarnessDiagnostic } from "@ai-sdk/harness/agent";
import { HarnessAgent } from "@ai-sdk/harness/agent";
import type { ExecutionHarnessAdapter } from "@workspace/agent-runtime";
import { createAgentSandboxProvider } from "@workspace/agent-runtime";
import { WORKBENCH_SANDBOX_PORTS } from "@workspace/backend/workbench";
import type { Dhis2Attachment } from "@workspace/dhis2-agent-core";
import {
  createDhis2SandboxConfig,
  SKILL_REGISTRY,
} from "@workspace/dhis2-agent-core";
import type { ToolSet } from "ai";

import { WORKBENCH_INSTRUCTIONS } from "./prompt.ts";

const WORKBENCH_SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1000;

export interface WorkbenchAgentOptions<Tools extends ToolSet> {
  attachments?: readonly Dhis2Attachment[];
  codexAuthJson?: string;
  dumpUrl?: string;
  executionHarness: ExecutionHarnessAdapter;
  image?: string;
  onLog?: (event: HarnessDiagnostic) => void;
  tools: Tools;
}

export const createWorkbenchAgent = <Tools extends ToolSet>(
  options: WorkbenchAgentOptions<Tools>
) => {
  const provider = createAgentSandboxProvider({
    bridgePorts: WORKBENCH_SANDBOX_PORTS,
    env: { ...options.executionHarness.sandboxEnvironment },
    resources: { vcpus: 8 },
    runtime: "node24",
    timeout: WORKBENCH_SANDBOX_TIMEOUT_MS,
  });

  return new HarnessAgent({
    harness: options.executionHarness.harness,
    id: "dhis2-workbench",
    instructions: WORKBENCH_INSTRUCTIONS,
    model: options.executionHarness.model,
    permissionMode: "allow-all",
    sandbox: provider,
    sandboxConfig: createDhis2SandboxConfig({
      attachments: options.attachments,
      codexAuthJson: options.codexAuthJson,
      dumpUrl: options.dumpUrl,
      image: options.image,
      overwriteCodexAuth: true,
    }),
    skills: [
      ...SKILL_REGISTRY.map((entry) => entry.skill),
      ...(options.executionHarness.additionalSkills ?? []),
    ],
    tools: options.tools,
    debug: options.onLog ? { enabled: true, level: "warn" } : undefined,
    onLog: options.onLog,
  });
};
