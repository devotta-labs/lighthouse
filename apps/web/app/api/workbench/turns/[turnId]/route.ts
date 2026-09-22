import { idSchema } from "@workspace/backend/validation";

import { getSession } from "@/lib/auth-server";
import { serverCaller } from "@/lib/trpc/server";

export const DELETE = async (
  _request: Request,
  { params }: { params: Promise<{ turnId: string }> }
) => {
  if (!(await getSession())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const { turnId } = await params;

  try {
    const caller = await serverCaller();
    await caller.workbenchRuns.removeQueuedTurn({
      turnId: idSchema("workbenchTurns").parse(turnId),
    });

    return Response.json({ ok: true });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 400 }
    );
  }
};
