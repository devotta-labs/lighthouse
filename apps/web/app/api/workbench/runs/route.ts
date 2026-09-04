import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { getToken } from "@/lib/auth-server";
import {
  readJsonRequest,
  workbenchRunRequestSchema,
} from "@/lib/workbench/request-schema";
import { startWorkbenchRun } from "@/lib/workbench/start-turn";

export async function POST(request: Request) {
  const token = await getToken();
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }
  const parsed = workbenchRunRequestSchema.safeParse(
    await readJsonRequest(request)
  );
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid Workbench run" },
      { status: 400 }
    );
  }
  const result = await startWorkbenchRun({
    attachments: parsed.data.attachments?.map(({ uploadId }) => ({
      uploadId: uploadId as Id<"workbenchUploads">,
    })),
    authToken: token,
    databaseId: parsed.data.databaseId as Id<"databases">,
    harness: parsed.data.harness,
    prompt: parsed.data.prompt,
    version: parsed.data.version,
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
