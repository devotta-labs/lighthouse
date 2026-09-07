import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import {
  type CodexCredentialPool,
  createCodexCredentialPool,
} from "@workspace/triage-agent";
import type { WorkbenchRunSink } from "@workspace/workbench-agent";
import { ConvexHttpClient } from "convex/browser";

import { getConvexSiteUrl, getConvexUrl } from "@/lib/convex-url";

export const workbenchConvexClient = (authToken?: string) => {
  const client = new ConvexHttpClient(getConvexUrl());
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
    const { artifactId } = (await response.json()) as {
      artifactId: Id<"artifacts">;
    };
    return artifactId;
  },
});
