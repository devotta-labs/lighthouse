import { HarnessAgent, type HarnessDiagnostic } from "@ai-sdk/harness/agent";
import type { Sandbox } from "@vercel/sandbox";
import {
  createAgentSandboxProvider,
  type ExecutionHarnessAdapter,
} from "@workspace/agent-runtime";
import {
  createDhis2SandboxConfig,
  type Dhis2Attachment,
  SKILL_REGISTRY,
} from "@workspace/dhis2-agent-core";
import type { ToolSet } from "ai";

import { WORKBENCH_INSTRUCTIONS } from "./prompt.ts";

const WORKBENCH_SANDBOX_PORTS = [4000, 8080] as const;
const WORKBENCH_SANDBOX_TIMEOUT_MS = 4 * 60 * 60 * 1000;

export interface WorkbenchAgentOptions<Tools extends ToolSet> {
  attachments?: readonly Dhis2Attachment[];
  codexAuthJson?: string;
  dumpUrl: string;
  executionHarness: ExecutionHarnessAdapter;
  image: string;
  onLog?: (event: HarnessDiagnostic) => void;
  overwriteCodexAuth?: boolean;
  sandbox?: Sandbox;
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
    sandbox: options.sandbox,
    timeout: WORKBENCH_SANDBOX_TIMEOUT_MS,
  });

  return new HarnessAgent({
    harness: options.executionHarness.harness,
    id: "dhis2-workbench",
    instructions: WORKBENCH_INSTRUCTIONS,
    permissionMode: "allow-all",
    sandbox: provider,
    sandboxConfig: createDhis2SandboxConfig({
      attachments: options.attachments,
      codexAuthJson: options.codexAuthJson,
      dumpUrl: options.dumpUrl,
      image: options.image,
      overwriteCodexAuth: options.overwriteCodexAuth,
    }),
    skills: [
      ...SKILL_REGISTRY.map((entry) => entry.skill),
      ...(options.executionHarness.additionalSkills ?? []),
    ],
    tools: options.tools,
    ...(options.onLog
      ? {
          debug: { enabled: true, level: "warn" as const },
          onLog: options.onLog,
        }
      : {}),
  });
};
