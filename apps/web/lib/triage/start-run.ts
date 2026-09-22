import { createHash, randomBytes } from "node:crypto";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  assertVercelAuth,
  buildTriagePrompt,
  buildVerifierPrompt,
  createConvexRunSink,
  createRun,
  type ExecutionHarnessProvider,
  fetchIssue,
  issueAttachments,
  ticketFields,
  ticketSnapshot,
  triageSessionId,
  verifierSessionId,
} from "@workspace/triage-agent";
import { start } from "workflow/api";
import { getToken } from "@/lib/auth-server";
import { convexClient } from "@/lib/convex";
import { captureAppError } from "@/lib/telemetry/client";
import {
  authorizeHarborApiKey,
  startHarborTriageRun,
} from "@/lib/triage/harbor";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";
import { triageWorkflow } from "@/workflows/triage/workflow";

const JIRA_KEY_PATTERN = /^DHIS2-\d+$/;

export type StartTriageRunResult =
  | {
      ok: true;
      convexRunId: Id<"triageRuns">;
      workflowRunId: string;
    }
  | { ok: false; error: string };

export async function startTriageRun(
  jiraKey: string,
  harness: ExecutionHarnessProvider,
  options: {
    harborApiKey?: string;
    rerunNote?: string;
    sandboxName?: string;
    skipVerifier?: boolean;
  } = {},
  requestAuthToken?: string
): Promise<StartTriageRunResult> {
  if (!JIRA_KEY_PATTERN.test(jiraKey)) {
    return { error: `Invalid ticket key: ${jiraKey}`, ok: false };
  }
  try {
    const authToken = options.harborApiKey
      ? undefined
      : (requestAuthToken ?? (await getToken()));
    if (!(authToken || options.harborApiKey)) {
      return { error: "Not authenticated", ok: false };
    }

    const client = convexClient(authToken);
    // Check before credential-pool access, Jira requests, or workflow startup.
    // The later Convex mutation still enforces its own access boundary.
    const authorized = options.harborApiKey
      ? await authorizeHarborApiKey(options.harborApiKey, "start")
      : await client.query(api.users.currentUser, {});
    if (!authorized) {
      return { error: "Not authenticated", ok: false };
    }
    const harnessAvailability = await getExecutionHarnessAvailability(harness);
    if (!harnessAvailability.available) {
      return { error: harnessAvailability.error, ok: false };
    }
    assertVercelAuth();

    const issue = await fetchIssue(jiraKey);
    const skipVerifier =
      Boolean(options.harborApiKey) || options.skipVerifier === true;
    const workflowToken = randomBytes(32).toString("base64url");
    const workflowCapabilityHash = createHash("sha256")
      .update(workflowToken)
      .digest("hex");
    const { runId } = options.harborApiKey
      ? await startHarborTriageRun({
          apiKey: options.harborApiKey,
          harness,
          ticket: ticketFields(issue),
          ticketSnapshot: ticketSnapshot(issue),
          workflowCapabilityHash,
        })
      : await createRun(
          client,
          ticketFields(issue),
          ticketSnapshot(issue),
          harness,
          workflowCapabilityHash,
          {
            rerunNote: options.rerunNote,
            skipVerifier,
          }
        );

    try {
      const run = await start(triageWorkflow, [
        {
          attachments: issueAttachments(issue),
          convexRunId: runId,
          harness,
          jiraKey,
          prompt: buildTriagePrompt(issue, options.rerunNote),
          skipVerifier,
          sessionId: triageSessionId(runId),
          verifierPrompt: buildVerifierPrompt(issue, options.rerunNote),
          verifierSessionId: verifierSessionId(runId),
          workflowToken,
          ...(options.sandboxName ? { sandboxName: options.sandboxName } : {}),
        },
      ]);
      await client.mutation(api.runs.attachWorkflow, {
        runId,
        workflowRunId: run.runId,
        workflowToken,
        ...(options.sandboxName
          ? { externalSandboxName: options.sandboxName }
          : {}),
      });

      return {
        convexRunId: runId,
        ok: true,
        workflowRunId: run.runId,
      };
    } catch (error) {
      captureAppError(error);
      const message = error instanceof Error ? error.message : String(error);
      await createConvexRunSink(
        client,
        runId,
        workflowToken,
        skipVerifier ? "triage" : "verifier"
      )
        .reportFailure(`Workflow launch failed: ${message}`)
        .catch((reportError) => {
          console.error(
            `[triage ${jiraKey}] Failed to record workflow launch failure:`,
            reportError
          );
        });
      return { error: message, ok: false };
    }
  } catch (error) {
    captureAppError(error);
    return { error: String(error), ok: false };
  }
}
