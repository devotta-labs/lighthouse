import { eq, inArray } from "drizzle-orm";

import type { Db } from "../../db/client";
import type { WorkbenchTurn } from "../../db/schema";
import { files, workbenchUploads } from "../../db/schema";
import type { TurnAttachment } from "../../schemas";
import { deleteFiles, generateUploadUrl } from "../../storage";
import { WORKBENCH_LIMITS } from "../../workbench";

const CONTENT_TYPE_CHARACTERS = 200;

export const consumeUploads = async (
  db: Db,
  ownerUserId: string,
  uploadIds: readonly string[]
): Promise<TurnAttachment[]> => {
  if (uploadIds.length > WORKBENCH_LIMITS.attachmentsPerTurn) {
    throw new Error(
      `A turn supports at most ${WORKBENCH_LIMITS.attachmentsPerTurn} attachments`
    );
  }

  if (new Set(uploadIds).size !== uploadIds.length) {
    throw new Error("Duplicate attachments are not allowed");
  }

  if (uploadIds.length === 0) {
    return [];
  }

  const uploads = await db
    .select()
    .from(workbenchUploads)
    .where(inArray(workbenchUploads.id, [...uploadIds]));

  const uploadsById = new Map(uploads.map((upload) => [upload.id, upload]));

  const storageIds = uploads.flatMap((upload) =>
    upload.storageId ? [upload.storageId] : []
  );

  const storedFiles =
    storageIds.length > 0
      ? await db
          .select({ id: files.id, size: files.size })
          .from(files)
          .where(inArray(files.id, storageIds))
      : [];

  const sizesByStorageId = new Map(
    storedFiles.map((file) => [file.id, file.size])
  );

  const attachments: TurnAttachment[] = [];

  for (const uploadId of uploadIds) {
    const upload = uploadsById.get(uploadId);

    if (
      !(
        upload &&
        upload.ownerUserId === ownerUserId &&
        upload.status === "ready" &&
        upload.storageId
      )
    ) {
      throw new Error("Attachment does not belong to the current user");
    }

    const size = sizesByStorageId.get(upload.storageId);

    if (size === undefined || size !== upload.size) {
      throw new Error("Attachment metadata is invalid");
    }

    attachments.push({
      fileName: upload.fileName,
      storageId: upload.storageId,
      uploadId: upload.id,
    });
  }

  await db
    .update(workbenchUploads)
    .set({ consumedAt: Date.now(), status: "consumed" })
    .where(inArray(workbenchUploads.id, [...uploadIds]));

  return attachments;
};

export const deleteTurnAttachments = async (
  db: Db,
  turn: Pick<WorkbenchTurn, "attachments">
): Promise<void> => {
  const attachments = turn.attachments ?? [];

  await deleteFiles(
    db,
    attachments.map((attachment) => attachment.storageId)
  );

  const uploadIds = attachments.flatMap((attachment) =>
    attachment.uploadId ? [attachment.uploadId] : []
  );

  if (uploadIds.length > 0) {
    await db
      .delete(workbenchUploads)
      .where(inArray(workbenchUploads.id, uploadIds));
  }
};

export const reserveAttachmentUpload = async (
  db: Db,
  ownerUserId: string,
  args: { contentType: string; fileName: string; size: number }
) => {
  const fileName = args.fileName.trim();

  if (!(fileName && fileName.length <= WORKBENCH_LIMITS.fileNameCharacters)) {
    throw new Error("Attachment filename is invalid");
  }

  if (
    !(
      Number.isInteger(args.size) &&
      args.size > 0 &&
      args.size <= WORKBENCH_LIMITS.attachmentBytes
    )
  ) {
    throw new Error("Attachment size is invalid");
  }

  const contentType = args.contentType.trim() || "application/octet-stream";

  if (contentType.length > CONTENT_TYPE_CHARACTERS) {
    throw new Error("Attachment content type is invalid");
  }

  const [upload] = await db
    .insert(workbenchUploads)
    .values({
      contentType,
      fileName,
      ownerUserId,
      size: args.size,
      status: "pending",
    })
    .returning({ id: workbenchUploads.id });

  if (!upload) {
    throw new Error("Could not reserve attachment upload");
  }

  return { uploadId: upload.id, uploadUrl: generateUploadUrl() };
};

export const finalizeUpload = async (
  db: Db,
  ownerUserId: string,
  args: { storageId: string; uploadId: string }
) => {
  const [upload] = await db
    .select()
    .from(workbenchUploads)
    .where(eq(workbenchUploads.id, args.uploadId))
    .limit(1);

  if (
    !(
      upload &&
      upload.ownerUserId === ownerUserId &&
      upload.status === "pending"
    )
  ) {
    throw new Error("Attachment upload is not available");
  }

  const [[metadata], [existing]] = await Promise.all([
    db
      .select({
        contentType: files.contentType,
        createdAt: files.createdAt,
        size: files.size,
      })
      .from(files)
      .where(eq(files.id, args.storageId))
      .limit(1),
    db
      .select({ id: workbenchUploads.id })
      .from(workbenchUploads)
      .where(eq(workbenchUploads.storageId, args.storageId))
      .limit(1),
  ]);

  if (existing) {
    throw new Error("Attachment storage object has already been claimed");
  }

  if (
    !(
      metadata &&
      metadata.createdAt >= upload.createdAt &&
      metadata.size === upload.size &&
      metadata.size <= WORKBENCH_LIMITS.attachmentBytes &&
      (!metadata.contentType || metadata.contentType === upload.contentType)
    )
  ) {
    throw new Error("Uploaded attachment does not match its reservation");
  }

  await db
    .update(workbenchUploads)
    .set({ status: "ready", storageId: args.storageId })
    .where(eq(workbenchUploads.id, args.uploadId));

  return { uploadId: args.uploadId };
};
