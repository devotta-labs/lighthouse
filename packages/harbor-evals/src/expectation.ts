import { triageResultSchema } from "@workspace/triage-agent/result-schema";
import { z } from "zod";

export const globalShellExpectationSchema = z.object({
  legacyVersions: z.array(z.string()).optional(),
  modernVersions: z.array(z.string()),
});

export const skillExpectationSchema = z.object({
  required: z.array(z.string()),
});

export const serviceWorkerExpectationSchema = z.object({
  required: z.boolean(),
});

export const expectedCheckSchema = z.object({
  dhis2Version: z.string(),
  verdict: triageResultSchema.shape.checks.element.shape.verdict,
  verdictSource: z.string(),
});

export const taskExpectationSchema = z.object({
  expectedArtifacts: z.array(
    z.object({
      displayName: z.string(),
      fileType: z.string(),
      required: z.boolean().optional(),
    })
  ),
  expectedProcess: z
    .object({
      globalShell: globalShellExpectationSchema.optional(),
      serviceWorker: serviceWorkerExpectationSchema.optional(),
      skills: skillExpectationSchema.optional(),
    })
    .optional(),
  expectedResult: z.object({
    checks: z.array(expectedCheckSchema),
    overallVerdict: triageResultSchema.shape.overallVerdict,
  }),
  jiraKey: z.string(),
  summary: z.string(),
});

export type GlobalShellExpectation = z.infer<
  typeof globalShellExpectationSchema
>;

export type SkillExpectation = z.infer<typeof skillExpectationSchema>;

export type ServiceWorkerExpectation = z.infer<
  typeof serviceWorkerExpectationSchema
>;

export type ExpectedCheck = z.infer<typeof expectedCheckSchema>;

export type TaskExpectation = z.infer<typeof taskExpectationSchema>;
