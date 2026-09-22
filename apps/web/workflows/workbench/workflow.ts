import { finalizeHarnessWorkflow } from "@ai-sdk/workflow-harness";
import { sleep } from "workflow";

import {
  completeWorkbenchTurn,
  failWorkbenchTurn,
  workbenchTurnStatus,
  workbenchWorkflowData,
} from "@/workflows/workbench/control-plane-step";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";
import { reserveWorkbenchExecution } from "@/workflows/workbench/reserve-credential-step";
import {
  createInitialWorkbenchState,
  runWorkbenchSlice,
} from "@/workflows/workbench/run-slice-step";
import { snapshotWorkbenchTranscript } from "@/workflows/workbench/snapshot-transcript-step";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

export const workbenchTurnWorkflow = async (
  input: WorkbenchTurnWorkflowInput
) => {
  "use workflow";

  try {
    const initialStatus = await workbenchTurnStatus(input);

    if (initialStatus === "deleted" || initialStatus === "cancelled") {
      return null;
    }

    if (initialStatus !== "queued" && initialStatus !== "running") {
      throw new Error(
        `Workbench turn is ${initialStatus}, expected queued or running`
      );
    }

    while (!(await reserveWorkbenchExecution(input))) {
      await sleep("10s");
    }

    const status = await workbenchTurnStatus(input);

    if (status === "deleted" || status === "cancelled") {
      return null;
    }

    if (status !== "running") {
      throw new Error(`Workbench turn is ${status}, expected running`);
    }

    const data = await workbenchWorkflowData(input);
    let state = await createInitialWorkbenchState(input, data);

    do {
      state = await runWorkbenchSlice({ input, state });
    } while (state.status === "ready_for_next_step");

    if (state.status !== "finished") {
      throw new Error(
        state.error ?? `Workbench turn ended with ${state.status}`
      );
    }

    const transcript = await snapshotWorkbenchTranscript(data.turn.index);
    await completeWorkbenchTurn(input, state, transcript);

    return finalizeHarnessWorkflow(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failWorkbenchTurn(input, message);
    throw error;
  }
};
