import { idSchema } from "@workspace/backend/validation";

import { getSession } from "@/lib/auth-server";
import { serverCaller } from "@/lib/trpc/server";
import {
  readJsonRequest,
  workbenchTurnLaunchSchema,
} from "@/lib/workbench/request-schema";
import { launchWorkbenchTurn } from "@/lib/workbench/start-turn";

export const POST = async (
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) => {
  if (!(await getSession())) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const parsed = workbenchTurnLaunchSchema.safeParse(
    await readJsonRequest(request)
  );

  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid Workbench turn" },
      { status: 400 }
    );
  }

  const { runId } = await params;
  const parsedRunId = idSchema("workbenchRuns").safeParse(runId);

  if (!parsedRunId.success) {
    return Response.json(
      { error: "Invalid Workbench run", ok: false },
      { status: 400 }
    );
  }

  const result = await launchWorkbenchTurn({
    client: await serverCaller(),
    runId: parsedRunId.data,
    turnId: parsed.data.turnId,
    workflowToken: parsed.data.workflowToken,
  });

  return Response.json(result, { status: result.ok ? 201 : 400 });
};
