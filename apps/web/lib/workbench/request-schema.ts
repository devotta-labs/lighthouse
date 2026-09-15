import { executionHarnessProviderSchema } from "@workspace/backend/triage-schemas";
import { idSchema } from "@workspace/backend/validation";
import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import { z } from "zod";

const attachmentSchema = z
  .object({ uploadId: idSchema("workbenchUploads") })
  .strict();

const promptSchema = z
  .string()
  .trim()
  .min(1, "Prompt is required")
  .max(WORKBENCH_LIMITS.promptCharacters);

const attachmentsSchema = z
  .array(attachmentSchema)
  .max(WORKBENCH_LIMITS.attachmentsPerTurn)
  .optional();

export const workbenchRunRequestSchema = z
  .object({
    attachments: attachmentsSchema,
    databaseId: idSchema("databases").optional(),
    harness: executionHarnessProviderSchema,
    prompt: promptSchema,
  })
  .strict();

export const workbenchTurnRequestSchema = z
  .object({ attachments: attachmentsSchema, prompt: promptSchema })
  .strict();

export async function readJsonRequest(request: Request): Promise<unknown> {
  const declaredLength = Number(request.headers.get("content-length") ?? 0);
  if (
    Number.isFinite(declaredLength) &&
    declaredLength > WORKBENCH_LIMITS.requestBytes
  ) {
    return null;
  }
  if (!request.body) {
    return null;
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    totalBytes += value.byteLength;
    if (totalBytes > WORKBENCH_LIMITS.requestBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    return null;
  }
}

export const workbenchTurnResponseSchema = z.discriminatedUnion("ok", [
  z.object({
    ok: z.literal(true),
    runId: idSchema("workbenchRuns"),
    turnId: idSchema("workbenchTurns"),
  }),
  z.object({
    ok: z.literal(false),
    code: z.literal("harness_disabled").optional(),
    error: z.string(),
    runId: idSchema("workbenchRuns").optional(),
    turnId: idSchema("workbenchTurns").optional(),
  }),
]);
export type StartTurnResult = z.infer<typeof workbenchTurnResponseSchema>;
