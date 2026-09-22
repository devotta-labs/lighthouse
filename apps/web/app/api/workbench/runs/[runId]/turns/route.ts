import { idSchema } from "@workspace/backend/validation";

import { getToken } from "@/lib/auth-server";
import {
  readJsonRequest,
  workbenchTurnLaunchSchema,
} from "@/lib/workbench/request-schema";
import { launchWorkbenchTurn } from "@/lib/workbench/start-turn";

export const POST = async (
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) => {
  const token = await getToken();

  if (!token) {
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

  const result = await launchWorkbenchTurn({
    authToken: token,
    runId: idSchema("workbenchRuns").parse(runId),
    turnId: parsed.data.turnId,
    workflowToken: parsed.data.workflowToken,
  });

  return Response.json(result, { status: result.ok ? 201 : 400 });
};
