import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";

import { getToken, isAuthenticated } from "@/lib/auth-server";
import { workbenchConvexClient } from "@/lib/workbench/convex";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ turnId: string }> }
) {
  if (!(await isAuthenticated())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { turnId } = await params;
  await workbenchConvexClient(token).mutation(
    api.workbenchRuns.removeQueuedTurn,
    { turnId: turnId as Id<"workbenchTurns"> }
  );
  return Response.json({ ok: true });
}
