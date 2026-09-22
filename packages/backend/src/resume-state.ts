import { z } from "zod";

const lifecycleFields = {
  data: z.json(),
  harnessId: z.string(),
  specificationVersion: z.literal("harness-v1"),
};

export const resumeSessionStateSchema = z.object({
  ...lifecycleFields,
  continueFrom: z
    .object({
      ...lifecycleFields,
      type: z.literal("continue-turn"),
      pendingToolApprovals: z
        .array(
          z.object({
            approvalId: z.string(),
            toolCallId: z.string(),
            toolName: z.string(),
            input: z.string(),
            kind: z.enum(["builtin", "custom"]),
            providerExecuted: z.boolean().optional(),
            nativeName: z.string().optional(),
          })
        )
        .optional(),
      pendingToolResults: z
        .array(
          z.object({
            toolCallId: z.string(),
            toolName: z.string(),
            input: z.string(),
          })
        )
        .optional(),
    })
    .optional(),
  type: z.literal("resume-session"),
});

export type ResumeSessionState = z.infer<typeof resumeSessionStateSchema>;
