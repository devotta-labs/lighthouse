import { tool } from "ai";
import { z } from "zod";

import { type HarnessFeedback, harnessFeedbackSchema } from "../agent/tools.ts";

export const verifierVerdictSchema = z.object({
  gate: z
    .enum(["passed", "failed"])
    .describe(
      "Pass unless the ticket is clearly too incomplete to attempt. When in doubt, pass."
    ),
  summary: z
    .string()
    .describe(
      "One direct ASD-STE100 Simplified Technical English sentence of at most 25 words that explains the gate."
    ),
  rationale: z
    .string()
    .describe(
      "Two or three short ASD-STE100 sentences of at most 60 words total. Give the decisive evidence and only missing information that materially limits reproduction."
    ),
  duplicateCandidates: z.array(
    z.object({
      confidence: z.enum(["high", "medium", "low"]),
      rationale: z
        .string()
        .describe(
          "At most two short ASD-STE100 sentences and 40 words. State the key match and key difference."
        ),
      snippet: z
        .string()
        .optional()
        .describe("The shortest useful source extract, not a full paragraph."),
      source: z.enum(["jira", "community"]),
      title: z.string(),
      url: z.url(),
    })
  ),
  sources: z.array(
    z.object({
      title: z.string(),
      url: z.url(),
    })
  ),
});

export type VerifierVerdict = z.infer<typeof verifierVerdictSchema>;

export interface VerifierRunSink {
  reportHarnessFeedback: (feedback: HarnessFeedback) => Promise<void>;
  reportVerdict: (verdict: VerifierVerdict) => Promise<void>;
}

export function createVerifierTools(sink: VerifierRunSink) {
  return {
    report_harness_feedback: tool({
      description:
        "Report a significant problem with the verifier harness, environment, tooling, or instructions. This does not affect the gate.",
      execute: async (feedback) => {
        await sink.reportHarnessFeedback(feedback);
        return { recorded: true };
      },
      inputSchema: harnessFeedbackSchema,
    }),
    report_verdict: tool({
      description:
        "Submit the verifier verdict exactly once after inspecting the ticket and completing bounded research across Jira, the Community of Practice, and official DHIS2 documentation.",
      execute: async (verdict) => {
        await sink.reportVerdict(verdict);
        return { recorded: true };
      },
      inputSchema: verifierVerdictSchema,
    }),
  };
}
