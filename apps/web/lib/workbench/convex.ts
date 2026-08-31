import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  type CodexCredentialPool,
  createCodexCredentialPool,
} from "@workspace/triage-agent";
import type { WorkbenchRunSink } from "@workspace/workbench-agent";
import { ConvexHttpClient } from "convex/browser";

const DEFAULT_CONVEX_URL = "http://127.0.0.1:3210";

export const workbenchConvexClient = (authToken?: string) => {
  const client = new ConvexHttpClient(
    process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL
  );
  if (authToken) {
    client.setAuth(authToken);
  }
  return client;
};

export const workbenchRunId = (runId: string): Id<"workbenchRuns"> =>
  runId as Id<"workbenchRuns">;

export const workbenchTurnId = (turnId: string): Id<"workbenchTurns"> =>
  turnId as Id<"workbenchTurns">;

export const workbenchCredentialPool = (): CodexCredentialPool => {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }
  return createCodexCredentialPool(workbenchConvexClient(), secret);
};

export const workbenchRunSink = (
  turnId: Id<"workbenchTurns">,
  workflowToken: string
): WorkbenchRunSink => ({
  uploadArtifact: async ({ data, displayName, fileName, fileType }) => {
    const client = workbenchConvexClient();
    const uploadUrl = await client.mutation(
      api.workbenchRuns.generateArtifactUploadUrl,
      { turnId, workflowToken }
    );
    const response = await fetch(uploadUrl, {
      body: new Uint8Array(data),
      headers: { "Content-Type": fileType },
      method: "POST",
    });
    if (!response.ok) {
      throw new Error(`Artifact upload failed with status ${response.status}`);
    }
    const { storageId } = (await response.json()) as {
      storageId: Id<"_storage">;
    };
    return await client.mutation(api.workbenchRuns.addArtifact, {
      displayName,
      fileName,
      fileType,
      storageId,
      turnId,
      workflowToken,
    });
  },
});
