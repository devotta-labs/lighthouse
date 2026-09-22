/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */
"use server";

import { api } from "@workspace/backend/convex/_generated/api";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  destroyTriageSandbox,
  stopExternalTriageSandbox,
} from "@workspace/triage-agent";
import { getRun } from "workflow/api";

import { getToken } from "@/lib/auth-server";
import { convexClient } from "@/lib/convex";
import { teardownTriageRun } from "@/lib/triage/cancel-run";
import { triageRunId } from "@/lib/triage/convex";
import { startTriageRun } from "@/lib/triage/start-run";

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
    const authToken = await getToken();

    if (!authToken) {
      return { error: "Not authenticated", ok: false };
    }

    const client = convexClient(authToken);
    const runId = triageRunId(convexRunId);

    const claim = await client.mutation(api.runs.requestCancellation, {
      runId,
    });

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
      const result = await client.mutation(api.runs.finalizeCancellation, {
        runId,
      });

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
