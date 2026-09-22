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

/* eslint-disable github/no-then, promise/prefer-await-to-then -- Zod catch defines a schema fallback and requires its argument. */
const cancellationErrorSchema = z
  .object({
    code: z.string().optional().catch(undefined),
    name: z.string().optional().catch(undefined),
    response: z
      .object({ status: z.number().optional().catch(undefined) })
      .optional()
      .catch(undefined),
    status: z.number().optional().catch(undefined),
    statusCode: z.number().optional().catch(undefined),
  })
  .catch({});
/* eslint-enable github/no-then, promise/prefer-await-to-then */

const isMissingResource = (cause: unknown): boolean => {
  const parsed = cancellationErrorSchema.parse(cause);
  const status = parsed.response?.status ?? parsed.statusCode ?? parsed.status;
  const { name, code } = parsed;
  const message = cause instanceof Error ? cause.message : String(cause);

  return (
    status === 404 ||
    status === 410 ||
    name === "WorkflowRunNotFoundError" ||
    name === "WorkflowRunCancelledError" ||
    code === "WORKFLOW_RUN_NOT_FOUND" ||
    code === "workflow_run_not_found" ||
    /\b404\b|not found|does not exist|already (?:deleted|stopped|cancelled)/iu.test(
      message
    )
  );
};

const tolerateMissing = async (
  operation: () => Promise<void>
): Promise<void> => {
  try {
    await operation();
  } catch (error) {
    if (!isMissingResource(error)) {
      throw error;
    }
  }
};

export const teardownTriageRun = async (
  runId: string,
  claim: CancellationClaim,
  dependencies: CancellationDependencies
): Promise<void> => {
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
};
