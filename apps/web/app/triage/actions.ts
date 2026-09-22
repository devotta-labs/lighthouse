/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */
"use server";

import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  destroyTriageSandbox,
  stopExternalTriageSandbox,
} from "@workspace/triage-agent";
import { getRun } from "workflow/api";

import { isAuthenticated } from "@/lib/auth-server";
import { teardownTriageRun } from "@/lib/triage/cancel-run";
import { startTriageRun } from "@/lib/triage/start-run";
import { serverCaller } from "@/lib/trpc/server";

export type StartTriageResult =
  | { ok: true; runId: string; workflowRunId: string }
  | { ok: false; error: string };

export const startTriage = async (
  jiraKey: string,
  harness: ExecutionHarnessProvider,
  options: { rerunNote?: string; skipVerifier?: boolean } = {}
): Promise<StartTriageResult> => {
  const started = await startTriageRun(jiraKey, harness, options);

  if (!started.ok) {
    return { error: started.error, ok: false };
  }

  return {
    ok: true,
    runId: started.convexRunId,
    workflowRunId: started.workflowRunId,
  };
};

export type CancelTriageResult = { ok: true } | { ok: false; error: string };

const MAX_FINALIZATION_BATCHES = 100;

export const cancelTriage = async (
  convexRunId: string
): Promise<CancelTriageResult> => {
  try {
    if (!(await isAuthenticated())) {
      return { error: "Not authenticated", ok: false };
    }

    const caller = await serverCaller();
    const runId = convexRunId;

    const claim = await caller.runs.requestCancellation({ runId });

    if (claim.status === "already_deleted") {
      return { ok: true };
    }

    if (claim.status === "finished") {
      return { error: "This run already finished.", ok: false };
    }

    await teardownTriageRun(convexRunId, claim, {
      cancelWorkflow: async (workflowRunId) => {
        await getRun(workflowRunId).cancel();
      },
      destroySandbox: destroyTriageSandbox,
      stopExternalSandbox: stopExternalTriageSandbox,
    });

    for (let attempt = 0; attempt < MAX_FINALIZATION_BATCHES; attempt += 1) {
      const result = await caller.runs.finalizeCancellation({ runId });

      if (result.done) {
        return { ok: true };
      }
    }

    throw new Error(
      "Cancellation cleanup exceeded the maximum number of batches."
    );
  } catch (error) {
    return { error: String(error), ok: false };
  }
};
