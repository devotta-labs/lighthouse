import { v } from "convex/values";

import { idSchema } from "../../src/validation";
import { WORKBENCH_LIMITS } from "../../src/workbench";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import {
  httpAction,
  internalMutation,
  internalQuery,
} from "../_generated/server";
import { requireWorkbenchTurnCapability } from "../authHelpers";

export const ARTIFACT_LIMIT = 200;

interface ArtifactMetadataInput {
  displayName: string;
  fileName: string;
  fileType: string;
}

const validateArtifactMetadata = ({
  displayName: rawDisplayName,
  fileName: rawFileName,
  fileType: rawFileType,
}: ArtifactMetadataInput): ArtifactMetadataInput => {
  const displayName = rawDisplayName.trim();
  const fileName = rawFileName.trim();
  const fileType = rawFileType.trim();

  if (
    !(
      fileName &&
      fileName.length <= WORKBENCH_LIMITS.fileNameCharacters &&
      displayName &&
      displayName.length <= 120 &&
      fileType &&
      fileType.length <= 200
    )
  ) {
    throw new Error("Artifact metadata is invalid");
  }

  return { displayName, fileName, fileType };
};

export const safeArtifact = async (
  ctx: Pick<QueryCtx, "storage">,
  artifact: Doc<"artifacts">
) => ({
  _creationTime: artifact._creationTime,
  _id: artifact._id,
  displayName: artifact.displayName,
  fileName: artifact.fileName,
  fileType: artifact.fileType,
  runId: artifact.runId,
  url: await ctx.storage.getUrl(artifact.storageId),
});

export const authorizeArtifactUpload = internalQuery({
  args: {
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await requireWorkbenchTurnCapability(
      ctx,
      args.turnId,
      args.workflowToken
    );

    if (turn.status !== "running") {
      throw new Error("Artifacts can only be added to a running turn");
    }

    return true;
  },
});

export const commitArtifactUpload = internalMutation({
  args: {
    displayName: v.string(),
    fileName: v.string(),
    fileType: v.string(),
    storageId: v.id("_storage"),
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const turn = await requireWorkbenchTurnCapability(
      ctx,
      args.turnId,
      args.workflowToken
    );

    if (turn.status !== "running") {
      throw new Error("Artifacts can only be added to a running turn");
    }

    const artifactMetadata = validateArtifactMetadata(args);

    const [metadata, existing] = await Promise.all([
      ctx.db.system.get("_storage", args.storageId),
      ctx.db
        .query("artifacts")
        .withIndex("by_runId", (q) => q.eq("runId", turn.runId))
        .take(ARTIFACT_LIMIT),
    ]);

    if (
      !(
        metadata &&
        metadata.size > 0 &&
        metadata.size <= WORKBENCH_LIMITS.attachmentBytes &&
        (!metadata.contentType || metadata.contentType === args.fileType)
      )
    ) {
      throw new Error("Artifact is missing or too large");
    }

    if (existing.length >= ARTIFACT_LIMIT) {
      throw new Error(`A run supports at most ${ARTIFACT_LIMIT} artifacts`);
    }

    return await ctx.db.insert("artifacts", {
      ...artifactMetadata,
      runId: turn.runId,
      storageId: args.storageId,
    });
  },
});

const bearerToken = (request: Request): string | null => {
  const authorization = request.headers.get("authorization");

  return authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim() || null
    : null;
};

export const uploadArtifact = httpAction(async (ctx, request) => {
  const url = new URL(request.url);

  const parsedTurnId = idSchema("workbenchTurns").safeParse(
    url.searchParams.get("turnId")
  );

  const turnId = parsedTurnId.success ? parsedTurnId.data : undefined;
  const workflowToken = bearerToken(request);

  const rawMetadata = {
    displayName: url.searchParams.get("displayName") ?? "",
    fileName: url.searchParams.get("fileName") ?? "",
    fileType: request.headers.get("content-type") ?? "",
  };

  if (!(turnId && workflowToken)) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  let artifactMetadata: ArtifactMetadataInput;

  try {
    artifactMetadata = validateArtifactMetadata(rawMetadata);
    await ctx.runQuery(internal.workbenchRuns.authorizeArtifactUpload, {
      turnId,
      workflowToken,
    });
  } catch {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const declaredSize = Number(request.headers.get("content-length"));

  if (
    Number.isFinite(declaredSize) &&
    declaredSize > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json({ error: "Artifact is too large" }, { status: 413 });
  }

  const bytes = await request.arrayBuffer();

  if (
    bytes.byteLength === 0 ||
    bytes.byteLength > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json(
      { error: "Artifact is empty or too large" },
      { status: 413 }
    );
  }

  const storageId = await ctx.storage.store(
    new Blob([bytes], { type: artifactMetadata.fileType })
  );

  try {
    const artifactId: Id<"artifacts"> = await ctx.runMutation(
      internal.workbenchRuns.commitArtifactUpload,
      {
        ...artifactMetadata,
        storageId,
        turnId,
        workflowToken,
      }
    );

    return Response.json({ artifactId }, { status: 201 });
  } catch {
    await ctx.storage.delete(storageId);

    return Response.json(
      { error: "Artifact could not be recorded" },
      { status: 409 }
    );
  }
});
