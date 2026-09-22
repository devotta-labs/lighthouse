import { count, eq } from "drizzle-orm";
import { z } from "zod";

import type { Db } from "../../db/client";
import { getDb, withTransaction } from "../../db/client";
import type { Artifact } from "../../db/schema";
import { artifacts } from "../../db/schema";
import { deleteFile, fileUrl, getFileMetadata, storeFile } from "../../storage";
import { WORKBENCH_LIMITS } from "../../workbench";
import { requireWorkbenchTurnCapability } from "../auth-helpers";

export const ARTIFACT_LIMIT = 200;

const DISPLAY_NAME_CHARACTERS = 120;

const FILE_TYPE_CHARACTERS = 200;

const HTTP_CREATED = 201;

const HTTP_UNAUTHORIZED = 401;

const HTTP_CONFLICT = 409;

const HTTP_PAYLOAD_TOO_LARGE = 413;

const turnIdSchema = z.uuid();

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
      displayName.length <= DISPLAY_NAME_CHARACTERS &&
      fileType &&
      fileType.length <= FILE_TYPE_CHARACTERS
    )
  ) {
    throw new Error("Artifact metadata is invalid");
  }

  return { displayName, fileName, fileType };
};

export const safeArtifact = (artifact: Artifact) => ({
  createdAt: artifact.createdAt,
  displayName: artifact.displayName,
  fileName: artifact.fileName,
  fileType: artifact.fileType,
  id: artifact.id,
  runId: artifact.workbenchRunId ?? undefined,
  url: fileUrl(artifact.storageId),
});

const requireRunningTurn = async (
  db: Db,
  turnId: string,
  workflowToken: string
) => {
  const turn = await requireWorkbenchTurnCapability(db, turnId, workflowToken);

  if (turn.status !== "running") {
    throw new Error("Artifacts can only be added to a running turn");
  }

  return turn;
};

export const authorizeArtifactUpload = async (
  db: Db,
  turnId: string,
  workflowToken: string
): Promise<true> => {
  await requireRunningTurn(db, turnId, workflowToken);

  return true;
};

export const commitArtifactUpload = async (
  db: Db,
  args: ArtifactMetadataInput & {
    storageId: string;
    turnId: string;
    workflowToken: string;
  }
): Promise<string> => {
  const turn = await requireRunningTurn(db, args.turnId, args.workflowToken);
  const artifactMetadata = validateArtifactMetadata(args);

  const [metadata, [existing]] = await Promise.all([
    getFileMetadata(db, args.storageId),
    db
      .select({ value: count() })
      .from(artifacts)
      .where(eq(artifacts.workbenchRunId, turn.runId)),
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

  if ((existing?.value ?? 0) >= ARTIFACT_LIMIT) {
    throw new Error(`A run supports at most ${ARTIFACT_LIMIT} artifacts`);
  }

  const [artifact] = await db
    .insert(artifacts)
    .values({
      ...artifactMetadata,
      storageId: args.storageId,
      workbenchRunId: turn.runId,
    })
    .returning({ id: artifacts.id });

  if (!artifact) {
    throw new Error("Artifact could not be recorded");
  }

  return artifact.id;
};

const bearerToken = (request: Request): string | null => {
  const authorization = request.headers.get("authorization");

  return authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length).trim() || null
    : null;
};

export const uploadWorkbenchArtifact = async (
  request: Request,
  db: Db = getDb()
): Promise<Response> => {
  const url = new URL(request.url);
  const parsedTurnId = turnIdSchema.safeParse(url.searchParams.get("turnId"));
  const turnId = parsedTurnId.success ? parsedTurnId.data : undefined;
  const workflowToken = bearerToken(request);

  const rawMetadata = {
    displayName: url.searchParams.get("displayName") ?? "",
    fileName: url.searchParams.get("fileName") ?? "",
    fileType: request.headers.get("content-type") ?? "",
  };

  if (!(turnId && workflowToken)) {
    return Response.json(
      { error: "Not authenticated" },
      { status: HTTP_UNAUTHORIZED }
    );
  }

  let artifactMetadata: ArtifactMetadataInput;

  try {
    artifactMetadata = validateArtifactMetadata(rawMetadata);
    await authorizeArtifactUpload(db, turnId, workflowToken);
  } catch {
    return Response.json(
      { error: "Not authenticated" },
      { status: HTTP_UNAUTHORIZED }
    );
  }

  const declaredSize = Number(request.headers.get("content-length"));

  if (
    Number.isFinite(declaredSize) &&
    declaredSize > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json(
      { error: "Artifact is too large" },
      { status: HTTP_PAYLOAD_TOO_LARGE }
    );
  }

  const bytes = await request.arrayBuffer();

  if (
    bytes.byteLength === 0 ||
    bytes.byteLength > WORKBENCH_LIMITS.attachmentBytes
  ) {
    return Response.json(
      { error: "Artifact is empty or too large" },
      { status: HTTP_PAYLOAD_TOO_LARGE }
    );
  }

  const storageId = await storeFile(
    db,
    new Uint8Array(bytes),
    artifactMetadata.fileType
  );

  try {
    const artifactId = await withTransaction(
      db,
      async (tx) =>
        await commitArtifactUpload(tx, {
          ...artifactMetadata,
          storageId,
          turnId,
          workflowToken,
        })
    );

    return Response.json({ artifactId }, { status: HTTP_CREATED });
  } catch {
    await deleteFile(db, storageId);

    return Response.json(
      { error: "Artifact could not be recorded" },
      { status: HTTP_CONFLICT }
    );
  }
};
