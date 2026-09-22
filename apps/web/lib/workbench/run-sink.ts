import { uploadWorkbenchArtifact } from "@workspace/backend/server/workbench/artifacts";
import { artifactUploadResponseSchema } from "@workspace/backend/validation";
import type { WorkbenchRunSink } from "@workspace/workbench-agent";

import { serviceCaller } from "@/lib/service-caller";

const ARTIFACT_UPLOAD_URL = "http://workbench.internal/workbench/artifacts";

type UploadArtifact = (request: Request) => Promise<Response>;

export const workbenchRunSink = (
  turnId: string,
  workflowToken: string,
  uploadArtifact: UploadArtifact = uploadWorkbenchArtifact
): WorkbenchRunSink => ({
  shareInstance: async ({ port }) =>
    await serviceCaller().workbenchSharing.shareInstance({
      port,
      turnId,
      workflowToken,
    }),
  unshareInstance: async ({ port }) => {
    await serviceCaller().workbenchSharing.unshareInstance({
      port,
      turnId,
      workflowToken,
    });
  },
  uploadArtifact: async ({ data, displayName, fileName, fileType }) => {
    const uploadUrl = new URL(ARTIFACT_UPLOAD_URL);
    uploadUrl.searchParams.set("displayName", displayName);
    uploadUrl.searchParams.set("fileName", fileName);
    uploadUrl.searchParams.set("turnId", turnId);

    const response = await uploadArtifact(
      new Request(uploadUrl, {
        body: new Uint8Array(data),
        headers: {
          Authorization: `Bearer ${workflowToken}`,
          "Content-Type": fileType,
        },
        method: "POST",
      })
    );

    if (!response.ok) {
      throw new Error(`Artifact upload failed with status ${response.status}`);
    }

    const { artifactId } = artifactUploadResponseSchema.parse(
      await response.json()
    );

    return artifactId;
  },
});
