import { api } from "@workspace/backend/convex/_generated/api";
import { idSchema } from "@workspace/backend/validation";
import { getToken } from "@/lib/auth-server";
import { convexClient } from "@/lib/convex";
import { captureAppError } from "@/lib/telemetry/client";

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ turnId: string }> }
) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const { turnId } = await params;
  try {
    await convexClient(token).mutation(api.workbenchRuns.removeQueuedTurn, {
      turnId: idSchema("workbenchTurns").parse(turnId),
    });
    return Response.json({ ok: true });
  } catch (error) {
    captureAppError(error);
    return Response.json({ error: String(error) }, { status: 400 });
  }
}
