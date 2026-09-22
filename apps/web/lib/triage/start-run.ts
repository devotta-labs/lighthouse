import { createHash, randomBytes } from "node:crypto";

import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import {
  assertVercelAuth,
  buildTriagePrompt,
  buildVerifierPrompt,
  createRun,
  createTriageRunSink,
  fetchIssue,
  issueAttachments,
  ticketFields,
  ticketSnapshot,
  triageSessionId,
  verifierSessionId,
} from "@workspace/triage-agent";
import { start } from "workflow/api";

import { serviceCaller } from "@/lib/service-caller";
import {
  authorizeHarborApiKey,
  startHarborTriageRun,
} from "@/lib/triage/harbor";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";
import { serverCaller } from "@/lib/trpc/server";
import { triageWorkflow } from "@/workflows/triage/workflow";

const JIRA_KEY_PATTERN = /^DHIS2-\d+$/u;

export type StartTriageRunResult =
  | {
      ok: true;
      convexRunId: string;
      workflowRunId: string;
    }
  | { ok: false; error: string };

export const startTriageRun = async (
  jiraKey: string,
  harness: ExecutionHarnessProvider,
  options: {
    harborApiKey?: string;
    rerunNote?: string;
    sandboxName?: string;
    skipVerifier?: boolean;
  } = {}
): Promise<StartTriageRunResult> => {
  if (!JIRA_KEY_PATTERN.test(jiraKey)) {
    return { error: `Invalid ticket key: ${jiraKey}`, ok: false };
  }

  try {
    const caller = options.harborApiKey
      ? serviceCaller()
      : await serverCaller();

    const authorized = options.harborApiKey
      ? await authorizeHarborApiKey(options.harborApiKey, "start")
      : await caller.users.currentUser();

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
          caller,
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
          sessionId: triageSessionId(runId),
          skipVerifier,
          verifierPrompt: buildVerifierPrompt(issue, options.rerunNote),
          verifierSessionId: verifierSessionId(runId),
          workflowToken,
          sandboxName: options.sandboxName,
        },
      ]);

      await caller.runs.attachWorkflow({
        runId,
        workflowRunId: run.runId,
        workflowToken,
        externalSandboxName: options.sandboxName,
      });

      return {
        convexRunId: runId,
        ok: true,
        workflowRunId: run.runId,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      try {
        await createTriageRunSink(
          caller,
          runId,
          workflowToken,
          skipVerifier ? "triage" : "verifier"
        ).reportFailure(`Workflow launch failed: ${message}`);
      } catch (reportError) {
        console.error(
          `[triage ${jiraKey}] Failed to record workflow launch failure:`,
          reportError
        );
      }

      return { error: message, ok: false };
    }
  } catch (error) {
    return { error: String(error), ok: false };
  }
};
