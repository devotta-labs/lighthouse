import type { HarnessV1ResumeSessionState } from "@ai-sdk/harness";
import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  DHIS2_VERSIONS,
  type Dhis2VersionKey,
} from "@workspace/backend/constants";
import { api } from "@workspace/backend/convex/_generated/api";
import {
  createExecutionHarness,
  ExecutionHarnessConfigurationError,
} from "@workspace/triage-agent";
import {
  buildWorkbenchPrompt,
  createWorkbenchAgent,
  createWorkbenchTools,
  getWorkbenchSandbox,
  workbenchSandboxName,
} from "@workspace/workbench-agent";
import { FatalError, getWritable } from "workflow";

import {
  workbenchConvexClient,
  workbenchCredentialPool,
  workbenchRunId,
  workbenchRunSink,
  workbenchTurnId,
} from "@/lib/workbench/convex";
import { runHarnessTimeSlice } from "@/workflows/triage/run-harness-time-slice";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

const imageForVersion = (version: string): string => {
  const match = DHIS2_VERSIONS.find((candidate) => candidate.key === version);
  if (!match) {
    throw new FatalError(`Unsupported DHIS2 version: ${version}`);
  }
  return match.image;
};

export async function runWorkbenchSlice({
  input,
  state,
}: {
  input: WorkbenchTurnWorkflowInput;
  state: HarnessWorkflowState;
}): Promise<HarnessWorkflowState> {
  "use step";

  const client = workbenchConvexClient();
  const turnId = workbenchTurnId(input.turnId);
  const data = await client.query(api.workbenchRuns.workflowData, {
    turnId,
    workflowToken: input.workflowToken,
  });
  let executionHarness: ReturnType<typeof createExecutionHarness>;
  try {
    executionHarness = createExecutionHarness(data.run.harness);
  } catch (error) {
    if (error instanceof ExecutionHarnessConfigurationError) {
      const fatalError = new FatalError(error.message);
      fatalError.cause = error;
      throw fatalError;
    }
    throw error;
  }

  const runId = workbenchRunId(input.convexRunId);
  const credentialPool =
    executionHarness.provider === "codex"
      ? workbenchCredentialPool()
      : undefined;
  const credential = credentialPool
    ? await credentialPool.acquire(runId)
    : undefined;
  if (executionHarness.provider === "codex" && !credential) {
    throw new FatalError("No Codex credential is currently available");
  }

  const sandboxName = workbenchSandboxName(input.convexRunId);
  const sandbox =
    data.run.sandboxState === "stopped"
      ? await getWorkbenchSandbox(sandboxName).catch(() => undefined)
      : undefined;
  const attachments = data.turn.attachments
    .filter(
      (attachment): attachment is { fileName: string; url: string } =>
        typeof attachment.url === "string"
    )
    .map((attachment) => ({
      filename: `turn-${data.turn.index}-${attachment.fileName}`,
      mimeType: "application/octet-stream",
      size: 0,
      url: attachment.url,
    }));
  const agent = createWorkbenchAgent({
    attachments,
    codexAuthJson: credential?.authJson ?? data.codexAuthJson,
    dumpUrl: data.run.dumpUrl,
    executionHarness,
    image: imageForVersion(data.run.version),
    overwriteCodexAuth: data.run.sandboxState === "stopped",
    sandbox,
    tools: createWorkbenchTools(workbenchRunSink(turnId, input.workflowToken)),
  });

  const nextState = await runHarnessTimeSlice({
    agent,
    destroyOnFinish: false,
    state,
    writable: getWritable({
      namespace: `workbench-turn-${data.turn.index}`,
    }),
  });
  await client.mutation(api.workbenchRuns.markSandboxRunning, {
    turnId,
    workflowToken: input.workflowToken,
  });
  return nextState;
}

export const createInitialWorkbenchState = async (
  input: WorkbenchTurnWorkflowInput,
  data: {
    resumeFrom?: unknown;
    run: {
      databaseName: string;
      dumpUrl: string;
      version: string;
    };
    turn: {
      attachments: Array<{ fileName: string }>;
      index: number;
      prompt: string;
    };
  }
): Promise<HarnessWorkflowState> => {
  "use step";

  return {
    prompt: buildWorkbenchPrompt({
      attachments: data.turn.attachments.map(
        (attachment) => `turn-${data.turn.index}-${attachment.fileName}`
      ),
      databaseName: data.run.databaseName,
      dumpUrl: data.run.dumpUrl,
      prompt: data.turn.prompt,
      turnIndex: data.turn.index,
      version: data.run.version as Dhis2VersionKey,
    }),
    ...(data.resumeFrom
      ? { resumeFrom: data.resumeFrom as HarnessV1ResumeSessionState }
      : {}),
    sessionId: `workbench-${input.convexRunId}`,
    status: "not_started",
  };
};
