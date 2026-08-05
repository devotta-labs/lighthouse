import { tool } from "ai";
import { z } from "zod";

const checkSchema = z.object({
  dhis2Version: z
    .string()
    .describe(
      'The DHIS2 version line this check ran against, e.g. "2.44 (dev)", "2.43", "2.42", "2.41".'
    ),
  apps: z
    .array(
      z.object({
        id: z.string().describe('App id, e.g. "capture".'),
        version: z
          .string()
          .describe(
            "The exact app version that was tested, as reported by the instance."
          ),
      })
    )
    .describe(
      "The apps involved in this check with the exact versions tested. Empty for API-only checks."
    ),
  verdict: z
    .enum(["reproduced", "notReproduced", "skipped"])
    .describe(
      "reproduced = the bug was observed on this version. notReproduced = the steps ran to completion and the bug was not observed. skipped = the check was not executed; details must say why, e.g. the feature does not exist on this version, or something prevented the check from running."
    ),
  details: z
    .string()
    .describe(
      "Markdown with two sections. '### Observed': concrete observations only — exact error messages, response codes, observed vs expected values — plain language first, evidence after; no speculation about causes. '### Environment': two-column markdown table (component, version) with the DHIS2 version and revision, the exact app versions tested, and the Global Shell version. Write the prose in ASD-STE100 Simplified Technical English: short sentences, active voice, simple words; keep technical terms and evidence exact."
    ),
});

export const triageResultSchema = z.object({
  overallVerdict: z
    .enum(["reproduced", "notReproducible", "needsHuman"])
    .describe(
      "reproduced = observed on at least one version. notReproducible = every applicable check came back clean; checks skipped because the feature does not exist on that version do not count against this. needsHuman = the evidence is inconclusive, or a version was skipped for any reason other than the feature not existing there."
    ),
  summary: z
    .string()
    .describe(
      "Markdown: a bold one-line plain-language conclusion, a short factual overview of what was observed across versions, then one '### Steps to reproduce' section with portable steps. State facts and observations only; do not infer root causes or guess at explanations. Write the prose in ASD-STE100 Simplified Technical English: short sentences, active voice, simple words; keep technical terms and evidence exact."
    ),
  checks: z
    .array(checkSchema)
    .describe("One entry per DHIS2 version tested, newest first."),
});

export type TriageResult = z.infer<typeof triageResultSchema>;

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
      description:
        "Submit the final structured result of this triage run. Call this exactly once, after all version checks are done and any artifacts are uploaded. Report only what you directly observed: never infer a verdict for a version you did not test, and never speculate about causes.",
      execute: async (result) => {
        await sink.reportResult(result);
        return { recorded: true };
      },
      inputSchema: triageResultSchema,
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
