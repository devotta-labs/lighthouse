import { idSchema } from "@workspace/backend/validation";
import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import { z } from "zod";
/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

export const workbenchTurnLaunchSchema = z.strictObject({
  turnId: idSchema("workbenchTurns"),
  workflowToken: z.string().min(1),
});

type JsonRequest = z.infer<ReturnType<typeof z.json>>;

export const readJsonRequest = async (
  request: Request
): Promise<JsonRequest> => {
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
    return z.json().parse(JSON.parse(new TextDecoder().decode(bytes)));
  } catch {
    return null;
  }
};
