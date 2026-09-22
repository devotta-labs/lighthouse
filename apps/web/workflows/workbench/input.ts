import type { Id } from "@workspace/backend/convex/_generated/dataModel";

export interface WorkbenchTurnWorkflowInput {
  convexRunId: Id<"workbenchRuns">;
  turnId: Id<"workbenchTurns">;
  workflowToken: string;
}
