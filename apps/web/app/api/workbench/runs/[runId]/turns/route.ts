import type { Id } from "@workspace/backend/convex/_generated/dataModel";

import { getToken } from "@/lib/auth-server";
import {
  readJsonRequest,
  workbenchTurnRequestSchema,
} from "@/lib/workbench/request-schema";
import { enqueueWorkbenchTurn } from "@/lib/workbench/start-turn";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const parsed = workbenchTurnRequestSchema.safeParse(
    await readJsonRequest(request)
  );
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid Workbench turn" },
      { status: 400 }
    );
  }
  const { runId } = await params;
  const result = await enqueueWorkbenchTurn({
    attachments: parsed.data.attachments?.map(({ uploadId }) => ({
      uploadId: uploadId as Id<"workbenchUploads">,
    })),
    authToken: token,
    prompt: parsed.data.prompt,
    runId: runId as Id<"workbenchRuns">,
  });
  const status = result.ok
    ? 201
    : result.error?.includes("Not authenticated")
      ? 401
      : result.error?.includes("Forbidden")
        ? 403
        : 400;
  return Response.json(result, { status });
}
