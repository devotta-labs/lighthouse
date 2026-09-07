import { triageSessionId } from "@workspace/triage-agent";
import { z } from "zod";

export interface CancellationClaim {
  externalSandboxName: string | null;
  started: boolean;
  workflowRunId: string | null;
}

interface CancellationDependencies {
  cancelWorkflow: (workflowRunId: string) => Promise<void>;
  destroySandbox: (sessionId: string) => Promise<void>;
  stopExternalSandbox: (name: string) => Promise<void>;
}

const cancellationErrorSchema = z
  .object({
    status: z.number().optional().catch(undefined),
    statusCode: z.number().optional().catch(undefined),
    response: z
      .object({ status: z.number().optional().catch(undefined) })
      .optional()
      .catch(undefined),
    code: z.string().optional().catch(undefined),
    name: z.string().optional().catch(undefined),
  })
  .catch({});

function isMissingResource(error: unknown): boolean {
  const parsed = cancellationErrorSchema.parse(error);
  const status = parsed.response?.status ?? parsed.statusCode ?? parsed.status;
  const { name, code } = parsed;
  const message = error instanceof Error ? error.message : String(error);
  return (
    status === 404 ||
    status === 410 ||
    name === "WorkflowRunNotFoundError" ||
    name === "WorkflowRunCancelledError" ||
    code === "WORKFLOW_RUN_NOT_FOUND" ||
    code === "workflow_run_not_found" ||
    /\b404\b|not found|does not exist|already (?:deleted|stopped|cancelled)/i.test(
      message
    )
  );
}

async function tolerateMissing(operation: () => Promise<void>): Promise<void> {
  try {
    await operation();
  } catch (error) {
    if (!isMissingResource(error)) {
      throw error;
    }
  }
}

export async function teardownTriageRun(
  runId: string,
  claim: CancellationClaim,
  dependencies: CancellationDependencies
): Promise<void> {
  const { workflowRunId, externalSandboxName, started } = claim;
  if (workflowRunId) {
    await tolerateMissing(() => dependencies.cancelWorkflow(workflowRunId));
  }
  if (externalSandboxName) {
    await tolerateMissing(() =>
      dependencies.stopExternalSandbox(externalSandboxName)
    );
  } else if (started) {
    await tolerateMissing(() =>
      dependencies.destroySandbox(triageSessionId(runId))
    );
  }
}
