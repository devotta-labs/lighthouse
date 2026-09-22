import { createHash } from "node:crypto";
import type { HarnessWorkflowState } from "@ai-sdk/workflow-harness";
import {
  addBreadcrumb,
  captureException,
  flush,
  logger,
  startSpan,
  withIsolationScope,
} from "@sentry/nextjs";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { getStepMetadata, getWorkflowMetadata } from "workflow";
import { convexClient } from "@/lib/convex";
import { terminalAttemptHistory } from "./attempt-history";
import { bestEffort } from "./best-effort";
import { describeError, redactText } from "./privacy";

interface RunContext {
  provider?: string;
  stage: string;
  target: Id<"triageRuns"> | Id<"workbenchTurns">;
  workflowToken: string;
}
interface Diagnostic {
  level: string;
  message: string;
  subsystem: string;
}
const TELEMETRY_TIMEOUT_MS = 2000;

export async function observeHarnessAttempt(
  context: RunContext,
  operation: (
    onLog: (event: Diagnostic) => void
  ) => Promise<HarnessWorkflowState>
): Promise<HarnessWorkflowState> {
  const step = getStepMetadata();
  const workflow = getWorkflowMetadata();
  const fields = {
    target: context.target,
    workflowToken: context.workflowToken,
    stage: context.stage,
    stepId: step.stepId,
    attempt: step.attempt,
    workflowRunId: workflow.workflowRunId,
  };
  const record = (status: "started" | "finished" | "failed", error?: unknown) =>
    bestEffort(() =>
      convexClient().mutation(api.runTelemetry.recordAttempt, {
        ...fields,
        status,
        ...(error === undefined ? {} : { error: describeError(error) }),
      })
    );
  return await withIsolationScope(async (scope) => {
    scope.setTags({
      source: "harness_attempt",
      terminal_failure: "false",
      notify: "false",
      run_id: context.target,
      workflow_run_id: workflow.workflowRunId,
      step_id: step.stepId,
      attempt: step.attempt,
      stage: context.stage,
      ...(context.provider ? { provider: context.provider } : {}),
    });
    const onLog = (event: Diagnostic) => {
      const message = redactText(event.message);
      const level =
        event.level === "error"
          ? "error"
          : event.level === "warn" || event.level === "warning"
            ? "warning"
            : "info";
      addBreadcrumb({ category: `harness.${event.subsystem}`, level, message });
      const attributes = {
        run_id: context.target,
        stage: context.stage,
        step_id: step.stepId,
        attempt: step.attempt,
        subsystem: event.subsystem,
      };
      if (level === "error") {
        console.error(message, attributes);
        logger.error(message, attributes);
        captureException(new Error(message), {
          tags: { subsystem: event.subsystem },
        });
      } else if (level === "warning") {
        console.warn(message, attributes);
        logger.warn(message, attributes);
      } else {
        console.info(message, attributes);
        logger.info(message, attributes);
      }
    };
    await record("started");
    try {
      return await startSpan(
        {
          name: "harness.attempt",
          op: "harness.execute",
          attributes: {
            "run.id": context.target,
            "harness.stage": context.stage,
            "harness.attempt": step.attempt,
          },
        },
        async (span) => {
          try {
            const result = await operation(onLog);
            if (result.status === "failed") {
              const error = new Error(
                result.error ?? "Harness returned a failed state"
              );
              await record("failed", error);
              captureException(error, {
                extra: { error_details: describeError(error) },
              });
              span.setStatus({ code: 2, message: "harness failed" });
            } else {
              await record("finished");
              span.setStatus({ code: 1 });
            }
            logger.info("Harness attempt completed", {
              run_id: context.target,
              stage: context.stage,
              outcome: result.status,
              attempt: step.attempt,
            });
            return result;
          } catch (error) {
            await record("failed", error);
            captureException(error, {
              extra: { error_details: describeError(error) },
            });
            span.setStatus({ code: 2, message: "harness exception" });
            throw error;
          }
        }
      );
    } finally {
      await bestEffort(() => flush(TELEMETRY_TIMEOUT_MS));
    }
  });
}

export async function captureTerminalFailure(
  context: RunContext,
  finalError: string
): Promise<void> {
  await bestEffort(async () => {
    const history = await bestEffort(() =>
      convexClient().query(api.runTelemetry.history, {
        target: context.target,
        workflowToken: context.workflowToken,
      })
    );
    const { attempts, firstFailure } = terminalAttemptHistory(
      history ?? [],
      context.stage
    );
    const rootError = new Error(redactText(finalError));
    if (firstFailure?.error) {
      try {
        const parsed: unknown = JSON.parse(firstFailure.error);
        if (
          Array.isArray(parsed) &&
          parsed[0] &&
          typeof parsed[0].message === "string"
        ) {
          rootError.message = parsed[0].message;
          if (typeof parsed[0].stack === "string") {
            rootError.stack = parsed[0].stack;
          }
          if (typeof parsed[0].name === "string") {
            rootError.name = parsed[0].name;
          }
        }
      } catch {
        // The final error remains useful if a legacy diagnostic cannot be parsed.
      }
    }
    captureException(rootError, {
      event_id: createHash("sha256")
        .update(`terminal:${context.target}`)
        .digest("hex")
        .slice(0, 32),
      captureContext: {
        tags: {
          source: "harness_terminal",
          terminal_failure: "true",
          notify: "true",
          run_id: context.target,
          stage: context.stage,
          workflow_run_id: getWorkflowMetadata().workflowRunId,
        },
        extra: {
          final_error: redactText(finalError),
          first_failure:
            firstFailure?.error ??
            (firstFailure
              ? "Attempt started but did not record a completion; possible process interruption. Check Workflow event history."
              : "No earlier attempt diagnostics are available."),
          attempt_history: attempts.map((attempt) => ({
            attempt: attempt.attempt,
            step_id: attempt.stepId,
            stage: attempt.stage,
            status: attempt.status,
            started_at: attempt.startedAt,
            finished_at: attempt.finishedAt,
            error: attempt.error,
          })),
          history_available: history !== undefined,
        },
      },
    });
    logger.error("Harness run failed after retries", {
      run_id: context.target,
      stage: context.stage,
      outcome: "failed",
    });
  });
  await bestEffort(() => flush(TELEMETRY_TIMEOUT_MS));
}
