import type { Id } from "@workspace/backend/convex/_generated/dataModel";

import { isAuthenticated } from "@/lib/auth-server";
import { enqueueWorkbenchTurn } from "@/lib/workbench/start-turn";

interface RequestBody {
  attachments?: Array<{ fileName: string; storageId: Id<"_storage"> }>;
  prompt?: string;
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as RequestBody | null;
  if (!body?.prompt?.trim()) {
    return Response.json({ error: "Prompt is required" }, { status: 400 });
  }
  const { runId } = await params;
  const result = await enqueueWorkbenchTurn({
    attachments: body.attachments,
    prompt: body.prompt,
    runId: runId as Id<"workbenchRuns">,
  });
  return Response.json(result, { status: result.ok ? 201 : 500 });
}
