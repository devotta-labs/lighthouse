import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";

import { isAuthenticated } from "@/lib/auth-server";
import { startWorkbenchRun } from "@/lib/workbench/start-turn";

interface RequestBody {
  attachments?: Array<{ fileName: string; storageId: Id<"_storage"> }>;
  databaseId?: Id<"databases">;
  harness?: ExecutionHarnessProvider;
  prompt?: string;
  version?: string;
}

const isHarness = (value: unknown): value is ExecutionHarnessProvider =>
  value === "claude-code" || value === "codex";

export async function POST(request: Request) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const body = (await request.json().catch(() => null)) as RequestBody | null;
  if (
    !(
      body?.databaseId &&
      body.prompt?.trim() &&
      body.version &&
      isHarness(body.harness)
    )
  ) {
    return Response.json({ error: "Invalid Workbench run" }, { status: 400 });
  }
  const result = await startWorkbenchRun({
    attachments: body.attachments,
    databaseId: body.databaseId,
    harness: body.harness,
    prompt: body.prompt,
    version: body.version,
  });
  return Response.json(result, { status: result.ok ? 201 : 500 });
}
