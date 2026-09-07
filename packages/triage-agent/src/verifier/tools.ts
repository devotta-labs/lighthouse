import { gradedVerifierVerdictSchema } from "@workspace/backend/verifier-verdict";
import { tool } from "ai";
import type { z } from "zod";

import { type HarnessFeedback, harnessFeedbackSchema } from "../agent/tools.ts";

export const verifierVerdictSchema = gradedVerifierVerdictSchema;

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
