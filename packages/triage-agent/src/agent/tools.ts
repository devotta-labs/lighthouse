import { type Experimental_SandboxSession, tool } from "ai";
import { z } from "zod";

import {
  TRIAGE_RESULT_FORMATTING,
  TRIAGE_RESULT_JSON_SCHEMA_PATH,
  type TriageResult,
  triageResultSchema,
} from "./result-schema.ts";

export {
  type TriageResult,
  triageResultSchema,
} from "./result-schema.ts";

const MAX_TRIAGE_RESULT_BYTES = 256 * 1024;

export const harnessFeedbackSchema = z.object({
  category: z
    .enum(["environment", "tooling", "instructions"])
    .describe(
      "environment = the sandbox, network, or other infrastructure failed or misbehaved. tooling = a tool you needed was broken, missing, or inadequate. instructions = your instructions or a skill did not match how something actually behaves."
    ),
  summary: z
    .string()
    .describe(
      "One line naming the problem, written so that reports of the same problem from different runs read alike."
    ),
  detail: z
    .string()
    .describe(
      "What you were trying to do, what happened instead (exact commands, error messages, observed behavior), and the workaround you used if you found one."
    ),
});

export type HarnessFeedback = z.infer<typeof harnessFeedbackSchema>;

export interface TriageArtifact {
  data: Uint8Array;
  displayName: string;
  fileName: string;
  fileType: string;
}

export interface TriageRunSink {
  reportFailure: (error: string) => Promise<void>;
  reportHarnessFeedback: (feedback: HarnessFeedback) => Promise<void>;
  reportResult: (result: TriageResult) => Promise<void>;
  uploadArtifact: (artifact: TriageArtifact) => Promise<string>;
}

const MIME_TYPES: Record<string, string> = {
  csv: "text/csv",
  gif: "image/gif",
  har: "application/json",
  html: "text/html",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  json: "application/json",
  log: "text/plain",
  md: "text/markdown",
  mp4: "video/mp4",
  pdf: "application/pdf",
  png: "image/png",
  sh: "text/x-shellscript",
  txt: "text/plain",
  webm: "video/webm",
};

function fileTypeFor(fileName: string): string {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return MIME_TYPES[extension] ?? "application/octet-stream";
}

async function readTriageResult(
  sandbox: Experimental_SandboxSession,
  path: string
): Promise<TriageResult> {
  const data = await sandbox.readBinaryFile({ path });
  if (!data || data.length === 0) {
    throw new Error(`Triage result file not found or empty: ${path}`);
  }
  if (data.length > MAX_TRIAGE_RESULT_BYTES) {
    throw new Error(
      `Triage result file exceeds the ${MAX_TRIAGE_RESULT_BYTES}-byte limit: ${path}`
    );
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(data)
    );
  } catch (error) {
    throw new Error(`Triage result file is not valid UTF-8 JSON: ${path}`, {
      cause: error,
    });
  }

  const result = triageResultSchema.safeParse(parsedJson);
  if (!result.success) {
    throw new Error(
      `Triage result file does not match the required schema: ${path}`,
      { cause: result.error }
    );
  }
  return result.data;
}

export function createTriageTools(sink: TriageRunSink) {
  return {
    report_harness_feedback: tool({
      description:
        "Report a problem in your harness or environment to the people who maintain it: infrastructure that failed, a tool that was broken, missing, or inadequate, or instructions/skills that have drifted from how things actually behave. File only when the problem was outside your control and cost you real effort (you retried, worked around it, or degraded your approach); a hiccup one retry fixed does not qualify. One call per distinct problem, filed as soon as you have worked past it. This is a side channel: it never affects the triage verdict and never replaces report_result. Blockers caused by the ticket itself belong in a skipped check, not here.",
      execute: async (feedback) => {
        await sink.reportHarnessFeedback(feedback);
        return { recorded: true };
      },
      inputSchema: harnessFeedbackSchema,
    }),

    report_result: tool({
      description: `Submit the final structured result of this triage run from a JSON file in the sandbox. Read the exact result contract from ${TRIAGE_RESULT_JSON_SCHEMA_PATH}, write the complete result to a separate file, then call this exactly once with that file's literal absolute path after all version checks are done and any artifacts are uploaded. Do not inline the result or use shell expansion in the tool input. Report only what you directly observed: never infer a verdict for a version you did not test, and never speculate about causes. ${TRIAGE_RESULT_FORMATTING}`,
      execute: async ({ path }, { experimental_sandbox }) => {
        if (!experimental_sandbox) {
          throw new Error("report_result requires an active sandbox session.");
        }
        const result = await readTriageResult(experimental_sandbox, path);
        await sink.reportResult(result);
        return { recorded: true };
      },
      inputSchema: z.object({
        path: z
          .string()
          .min(1)
          .refine((value) => value.startsWith("/"), {
            message: "Path must be absolute.",
          })
          .describe(
            "Literal absolute path of the complete triage result JSON file inside the sandbox."
          ),
      }),
    }),
    upload_artifact: tool({
      description:
        "Upload a file from the sandbox as an artifact of this triage run. Upload one artifact per piece of evidence (request payload, log excerpt, recording), named so the steps to reproduce can reference it directly. Never bundle unrelated evidence into one file, and skip files the report does not refer to.",
      execute: async ({ path, displayName }, { experimental_sandbox }) => {
        if (!experimental_sandbox) {
          return { error: "No sandbox session available." };
        }
        const data = await experimental_sandbox.readBinaryFile({ path });
        if (!data || data.length === 0) {
          return { error: `File not found or empty: ${path}` };
        }
        const fileName = path.split("/").pop() ?? path;
        const artifactId = await sink.uploadArtifact({
          data,
          displayName,
          fileName,
          fileType: fileTypeFor(fileName),
        });
        return { artifactId, bytes: data.length, uploaded: true };
      },
      inputSchema: z.object({
        path: z
          .string()
          .describe("Absolute path of the file inside the sandbox."),
        displayName: z
          .string()
          .describe(
            'Short human-readable name shown in the tracker, e.g. "Reproduction recording (2.44)".'
          ),
      }),
    }),
  };
}
