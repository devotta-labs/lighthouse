import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import { api } from "@workspace/backend/convex/_generated/api";
import {
  createExecutionHarness,
  ExecutionHarnessConfigurationError,
} from "@workspace/triage-agent";
import {
  buildWorkbenchPrompt,
  createWorkbenchAgent,
  createWorkbenchTools,
} from "@workspace/workbench-agent";
import type { FunctionReturnType } from "convex/server";
import { FatalError, getWritable } from "workflow";
import { codexCredentialPool, convexClient } from "@/lib/convex";
import { observeHarnessAttempt } from "@/lib/telemetry/harness";

import { workbenchRunSink } from "@/lib/workbench/convex";
import { runHarnessTimeSlice } from "@/workflows/triage/run-harness-time-slice";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export async function runWorkbenchSlice({
  input,
  state,
}: {
  input: WorkbenchTurnWorkflowInput;
  state: HarnessWorkflowState;
}): Promise<HarnessWorkflowState> {
  "use step";

  return await observeHarnessAttempt(
    {
      target: input.turnId,
      workflowToken: input.workflowToken,
      stage: "workbench",
    },
    async (onLog) => {
      const client = convexClient();
      const turnId = input.turnId;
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

      const runId = input.convexRunId;
      const credentialPool =
        executionHarness.provider === "codex"
          ? codexCredentialPool()
          : undefined;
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
        onLog,
        codexAuthJson: credential?.authJson,
        dumpUrl: data.run.dumpUrl,
        executionHarness,
        tools: createWorkbenchTools(
          workbenchRunSink(turnId, input.workflowToken)
        ),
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
    }
  );
}

export const createInitialWorkbenchState = async (
  input: WorkbenchTurnWorkflowInput,
  data: FunctionReturnType<typeof api.workbenchRuns.workflowData>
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
    ...(data.resumeFrom ? { resumeFrom: data.resumeFrom } : {}),
    sessionId: `workbench-${input.convexRunId}`,
    status: "not_started",
  };
};
