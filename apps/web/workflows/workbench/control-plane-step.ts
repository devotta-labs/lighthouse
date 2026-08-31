import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import { api } from "@workspace/backend/convex/_generated/api";
import {
  destroyWorkbenchSandbox,
  readWorkbenchCodexAuth,
  workbenchSandboxName,
} from "@workspace/workbench-agent";

import {
  workbenchConvexClient,
  workbenchCredentialPool,
  workbenchRunId,
  workbenchTurnId,
} from "@/lib/workbench/convex";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";

export async function completeWorkbenchTurn(
  input: WorkbenchTurnWorkflowInput,
  state: HarnessWorkflowState
): Promise<void> {
  "use step";
  if (!state.resumeFrom) {
    throw new Error("Workbench turn finished without resumable session state");
  }
  const client = workbenchConvexClient();
  const data = await client.query(api.workbenchRuns.workflowData, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  let codexAuthJson: string | undefined;
  let codexLease:
    | Awaited<ReturnType<ReturnType<typeof workbenchCredentialPool>["acquire"]>>
    | undefined;
  if (data.run.harness === "codex") {
    codexAuthJson = await readWorkbenchCodexAuth(
      workbenchSandboxName(input.convexRunId)
    );
    if (codexAuthJson) {
      const pool = workbenchCredentialPool();
      codexLease =
        (await pool.acquire(workbenchRunId(input.convexRunId))) ?? undefined;
      if (codexLease) {
        await pool.save(
          workbenchRunId(input.convexRunId),
          codexLease,
          codexAuthJson
        );
      }
    }
  }
  const completion = await client.mutation(api.workbenchRuns.completeTurn, {
    ...(codexAuthJson ? { codexAuthJson } : {}),
    resumeFrom: state.resumeFrom,
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
  if (codexAuthJson && codexLease && completion.nextTurnId === null) {
    await workbenchCredentialPool().saveAndRelease(
      workbenchRunId(input.convexRunId),
      codexLease,
      codexAuthJson
    );
  }
}

export async function failWorkbenchTurn(
  input: WorkbenchTurnWorkflowInput,
  error: string
): Promise<void> {
  "use step";
  const client = workbenchConvexClient();
  const status = await client
    .query(api.workbenchRuns.turnStatus, {
      turnId: workbenchTurnId(input.turnId),
      workflowToken: input.workflowToken,
    })
    .catch(() => "deleted" as const);
  if (status === "cancelled" || status === "deleted") {
    return;
  }
  await client
    .mutation(api.workbenchRuns.failTurn, {
      error,
      turnId: workbenchTurnId(input.turnId),
      workflowToken: input.workflowToken,
    })
    .catch(() => {});
  const data = await client
    .query(api.workbenchRuns.workflowData, {
      turnId: workbenchTurnId(input.turnId),
      workflowToken: input.workflowToken,
    })
    .catch(() => null);
  if (data?.run.harness === "codex") {
    const pool = workbenchCredentialPool();
    const lease = await pool.acquire(workbenchRunId(input.convexRunId));
    if (lease) {
      const authJson = await readWorkbenchCodexAuth(
        workbenchSandboxName(input.convexRunId)
      ).catch(() => undefined);
      if (authJson) {
        await pool.saveAndRelease(
          workbenchRunId(input.convexRunId),
          lease,
          authJson
        );
      } else {
        await pool.release(workbenchRunId(input.convexRunId), lease);
      }
    }
  }
  await destroyWorkbenchSandbox(workbenchSandboxName(input.convexRunId)).catch(
    () => {}
  );
}

export async function workbenchTurnStatus(input: WorkbenchTurnWorkflowInput) {
  "use step";
  return await workbenchConvexClient().query(api.workbenchRuns.turnStatus, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
}

export async function workbenchWorkflowData(input: WorkbenchTurnWorkflowInput) {
  "use step";
  return await workbenchConvexClient().query(api.workbenchRuns.workflowData, {
    turnId: workbenchTurnId(input.turnId),
    workflowToken: input.workflowToken,
  });
}
