import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  createExecutionHarness,
  ExecutionHarnessConfigurationError,
} from "@workspace/triage-agent";
import {
  buildWorkbenchPrompt,
  createWorkbenchAgent,
  createWorkbenchTools,
} from "@workspace/workbench-agent";
import { FatalError, getWritable } from "workflow";

import { codexCredentialPool, serviceCaller } from "@/lib/service-caller";
import type { RouterOutputs } from "@/lib/trpc/types";
import { workbenchRunSink } from "@/lib/workbench/run-sink";
import { runHarnessTimeSlice } from "@/workflows/triage/run-harness-time-slice";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export const runWorkbenchSlice = async ({
  input,
  state,
}: {
  input: WorkbenchTurnWorkflowInput;
  state: HarnessWorkflowState;
}): Promise<HarnessWorkflowState> => {
  "use step";

  const client = serviceCaller();
  const { turnId } = input;

  const data = await client.workbenchRuns.workflowData({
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

  const runId = input.convexRunId;

  const credentialPool =
    executionHarness.provider === "codex" ? codexCredentialPool() : undefined;

  const credential = credentialPool
    ? await credentialPool.acquire(runId)
    : undefined;

  if (executionHarness.provider === "codex" && !credential) {
    throw new FatalError("No Codex credential is currently available");
  }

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
    codexAuthJson: credential?.authJson,
    dumpUrl: data.run.dumpUrl,
    executionHarness,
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

  return nextState;
};

// eslint-disable-next-line require-await -- Workflow step functions must be async for durable execution.
export const createInitialWorkbenchState = async (
  input: WorkbenchTurnWorkflowInput,
  data: RouterOutputs["workbenchRuns"]["workflowData"]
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
    }),
    resumeFrom: data.resumeFrom,
    sessionId: `workbench-${input.convexRunId}`,
    status: "not_started",
  };
};
