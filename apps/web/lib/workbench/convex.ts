import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import type { WorkbenchRunSink } from "@workspace/workbench-agent";

const DEFAULT_CONVEX_SITE_URL = "http://127.0.0.1:3211";

export const workbenchRunId = (runId: string): Id<"workbenchRuns"> =>
  runId as Id<"workbenchRuns">;

export const workbenchTurnId = (turnId: string): Id<"workbenchTurns"> =>
  turnId as Id<"workbenchTurns">;

export const workbenchRunSink = (
  turnId: Id<"workbenchTurns">,
  workflowToken: string
): WorkbenchRunSink => ({
  uploadArtifact: async ({ data, displayName, fileName, fileType }) => {
    const uploadUrl = new URL(
      "/workbench/artifacts",
      process.env.NEXT_PUBLIC_CONVEX_SITE_URL ?? DEFAULT_CONVEX_SITE_URL
    );
    uploadUrl.searchParams.set("displayName", displayName);
    uploadUrl.searchParams.set("fileName", fileName);
    uploadUrl.searchParams.set("turnId", turnId);
    const response = await fetch(uploadUrl, {
      body: new Uint8Array(data),
      headers: {
        Authorization: `Bearer ${workflowToken}`,
        "Content-Type": fileType,
      },
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Artifact upload failed with status ${response.status}`);
    }
    const { artifactId } = (await response.json()) as {
      artifactId: Id<"artifacts">;
    };
    return artifactId;
  },
});
