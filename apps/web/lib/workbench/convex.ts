import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { artifactUploadResponseSchema } from "@workspace/backend/validation";
import type { WorkbenchRunSink } from "@workspace/workbench-agent";

import { convexClient } from "@/lib/convex";
import { getConvexSiteUrl } from "@/lib/convex-url";

export const workbenchRunSink = (
  turnId: Id<"workbenchTurns">,
  workflowToken: string
): WorkbenchRunSink => ({
  shareInstance: async ({ port }) =>
    await convexClient().action(api.workbenchSharingActions.shareInstance, {
      port,
      turnId,
      workflowToken,
    }),
  unshareInstance: async ({ port }) => {
    await convexClient().action(api.workbenchSharingActions.unshareInstance, {
      port,
      turnId,
      workflowToken,
    });
  },
  uploadArtifact: async ({ data, displayName, fileName, fileType }) => {
    const uploadUrl = new URL("/workbench/artifacts", getConvexSiteUrl());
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

    const { artifactId } = artifactUploadResponseSchema.parse(
      await response.json()
    );

    return artifactId;
  },
});
