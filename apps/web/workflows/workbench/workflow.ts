import { finalizeHarnessWorkflow } from "@ai-sdk/workflow-harness";
import { sleep } from "workflow";

import {
  completeWorkbenchTurn,
  failWorkbenchTurn,
  workbenchTurnStatus,
  workbenchWorkflowData,
} from "@/workflows/workbench/control-plane-step";
import type { WorkbenchTurnWorkflowInput } from "@/workflows/workbench/input";
import {
  createInitialWorkbenchState,
  runWorkbenchSlice,
} from "@/workflows/workbench/run-slice-step";

export async function workbenchTurnWorkflow(input: WorkbenchTurnWorkflowInput) {
  "use workflow";

  try {
    let status = await workbenchTurnStatus(input);
    while (status === "queued") {
      await sleep("5s");
      status = await workbenchTurnStatus(input);
    }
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
    await completeWorkbenchTurn(input, state);
    return finalizeHarnessWorkflow(state);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await failWorkbenchTurn(input, message);
    throw error;
  }
}
