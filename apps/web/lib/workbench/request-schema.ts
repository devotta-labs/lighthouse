import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import { z } from "zod";

const attachmentSchema = z.object({ uploadId: z.string().min(1) }).strict();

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
    databaseId: z.string().min(1).optional(),
    harness: z.enum(["claude-code", "codex"]),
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
    return JSON.parse(new TextDecoder().decode(bytes)) as unknown;
  } catch {
    return null;
  }
}
