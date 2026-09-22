import { WorkflowChatTransport } from "@ai-sdk/workflow";
import {
  startedWorkflowRunSchema,
  triageRunRecordSchema,
  workflowRunResultSchema,
} from "@workspace/backend/triage-schemas";
import { errorResponseSchema } from "@workspace/backend/validation";
import type { InferUIMessageChunk } from "ai";
import type { z } from "zod";

import type { TriageUIMessage } from "../agent/triage-agent.ts";
import type { ExecutionHarnessProvider } from "../harness/index.ts";

export type TriageUIMessageChunk = InferUIMessageChunk<TriageUIMessage>;

export const DEFAULT_APP_URL = "http://localhost:3000";

export type StartedWorkflowRun = z.infer<typeof startedWorkflowRunSchema>;

export interface TailWorkflowRunOptions {
  abortSignal?: AbortSignal;
  apiKey?: string;
  appUrl: string;
  startIndex?: number;
  workflowRunId: string;
}

export type WorkflowRunResult = z.infer<typeof workflowRunResultSchema>;

export const resolveAppUrl = (): string =>
  (process.env.TRIAGE_APP_URL ?? DEFAULT_APP_URL).replace(/\/+$/u, "");

export const triageRunUrl = (
  appUrl: string,
  jiraKey: string,
  convexRunId: string
): string =>
  `${appUrl}/triage/${encodeURIComponent(jiraKey)}/runs/${encodeURIComponent(convexRunId)}`;

export const requestApp = async (
  ...args: Parameters<typeof fetch>
): Promise<Response> => {
  try {
    const [input, init] = args;

    const headers = new Headers(
      input instanceof Request ? input.headers : undefined
    );

    for (const [key, value] of new Headers(init?.headers)) {
      headers.set(key, value);
    }

    return await fetch(input, { ...init, headers });
  } catch (error) {
    throw new Error(
      `Could not reach the triage app at ${String(args[0])}. Start it with \`pnpm dev\` or point TRIAGE_APP_URL at a running deployment.`,
      { cause: error }
    );
  }
};

const jsonErrorField = (body: string): string | undefined => {
  try {
    const parsed = errorResponseSchema.safeParse(JSON.parse(body));

    return parsed.success ? parsed.data.error : undefined;
  } catch {
    // A non-JSON response has no structured error field.
  }
};

const responseError = async (response: Response): Promise<string> => {
  const body = await (async () => {
    try {
      return await response.text();
    } catch {
      return "";
    }
  })();

  return jsonErrorField(body) ?? (body || response.statusText);
};

export const startWorkflowRun = async ({
  appUrl,
  jiraKey,
  harness,
  sandboxName,
  apiKey,
}: {
  appUrl: string;
  jiraKey: string;
  harness: ExecutionHarnessProvider;
  sandboxName?: string;
  apiKey?: string;
}): Promise<StartedWorkflowRun> => {
  const headers = new Headers({ "content-type": "application/json" });

  if (apiKey) {
    headers.set("x-api-key", apiKey);
  }

  const response = await requestApp(`${appUrl}/api/triage/runs`, {
    body: JSON.stringify({ harness, jiraKey, sandboxName }),
    headers,
    method: "POST",
  });

  if (!response.ok) {
    throw new Error(
      `Starting a triage run for ${jiraKey} failed (${response.status}): ${await responseError(response)}`
    );
  }

  const parsed = startedWorkflowRunSchema.safeParse(await response.json());

  if (!parsed.success) {
    throw new Error(`The triage app did not return run ids for ${jiraKey}`, {
      cause: parsed.error,
    });
  }

  return parsed.data;
};

export const tailWorkflowRun = async ({
  appUrl,
  workflowRunId,
  apiKey,
  startIndex = 0,
  abortSignal,
}: TailWorkflowRunOptions): Promise<ReadableStream<TriageUIMessageChunk>> => {
  const transport = new WorkflowChatTransport<TriageUIMessage>({
    api: `${appUrl}/api/triage/runs`,
    fetch: (input, init) => {
      const headers = new Headers(init?.headers);

      if (apiKey) {
        headers.set("x-api-key", apiKey);
      }

      return requestApp(input, { ...init, headers });
    },
  });

  const stream = await transport.reconnectToStream({
    abortSignal,
    chatId: workflowRunId,
    startIndex,
  });

  if (!stream) {
    throw new Error(`No stream available for workflow run ${workflowRunId}.`);
  }

  return stream;
};

export const fetchWorkflowRunResult = async ({
  appUrl,
  workflowRunId,
  apiKey,
}: {
  appUrl: string;
  workflowRunId: string;
  apiKey?: string;
}): Promise<WorkflowRunResult> => {
  const response = await requestApp(
    `${appUrl}/api/triage/runs/${workflowRunId}/result`,
    { headers: apiKey ? { "x-api-key": apiKey } : undefined }
  );

  if (!response.ok) {
    throw new Error(
      `Reading workflow result ${workflowRunId} failed (${response.status}): ${await responseError(response)}`
    );
  }

  return workflowRunResultSchema.parse(await response.json());
};

export type TriageRunRecord = z.infer<typeof triageRunRecordSchema>;

export const fetchTriageRunRecord = async ({
  appUrl,
  convexRunId,
  apiKey,
}: {
  appUrl: string;
  convexRunId: string;
  apiKey?: string;
}): Promise<TriageRunRecord> => {
  const response = await requestApp(
    `${appUrl}/api/triage/runs/${convexRunId}`,
    { headers: apiKey ? { "x-api-key": apiKey } : undefined }
  );

  if (!response.ok) {
    throw new Error(
      `Reading triage run ${convexRunId} failed (${response.status}): ${await responseError(response)}`
    );
  }

  return triageRunRecordSchema.parse(await response.json());
};
