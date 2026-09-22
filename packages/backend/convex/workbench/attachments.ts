import { v } from "convex/values";

import { WORKBENCH_LIMITS } from "../../src/workbench";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { mutation } from "../_generated/server";
import { requireRole } from "../authHelpers";

export const consumeUploads = async (
  ctx: MutationCtx,
  ownerUserId: string,
  uploadIds: readonly Id<"workbenchUploads">[]
): Promise<NonNullable<Doc<"workbenchTurns">["attachments"]>> => {
  if (uploadIds.length > WORKBENCH_LIMITS.attachmentsPerTurn) {
    throw new Error(
      `A turn supports at most ${WORKBENCH_LIMITS.attachmentsPerTurn} attachments`
    );
  }

  if (new Set(uploadIds).size !== uploadIds.length) {
    throw new Error("Duplicate attachments are not allowed");
  }

  const attachments: NonNullable<Doc<"workbenchTurns">["attachments"]> = [];

  for (const uploadId of uploadIds) {
    const upload = await ctx.db.get(uploadId);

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

    const metadata = await ctx.db.system.get("_storage", upload.storageId);

    if (!metadata || metadata.size !== upload.size) {
      throw new Error("Attachment metadata is invalid");
    }

    attachments.push({
      fileName: upload.fileName,
      storageId: upload.storageId,
      uploadId: upload._id,
    });
  }

  const consumedAt = Date.now();

  for (const uploadId of uploadIds) {
    await ctx.db.patch(uploadId, { consumedAt, status: "consumed" });
  }

  return attachments;
};

export const deleteTurnAttachments = async (
  ctx: MutationCtx,
  turn: Doc<"workbenchTurns">
): Promise<void> => {
  for (const attachment of turn.attachments ?? []) {
    await ctx.storage.delete(attachment.storageId);

    if (attachment.uploadId) {
      await ctx.db.delete(attachment.uploadId);
    }
  }
};

export const generateAttachmentUploadUrl = mutation({
  args: {
    contentType: v.string(),
    fileName: v.string(),
    size: v.number(),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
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

    if (contentType.length > 200) {
      throw new Error("Attachment content type is invalid");
    }

    const createdAt = Date.now();

    const uploadId = await ctx.db.insert("workbenchUploads", {
      contentType,
      createdAt,
      fileName,
      ownerUserId: user._id,
      size: args.size,
      status: "pending",
    });

    return { uploadId, uploadUrl: await ctx.storage.generateUploadUrl() };
  },
});

export const finalizeAttachmentUpload = mutation({
  args: {
    storageId: v.id("_storage"),
    uploadId: v.id("workbenchUploads"),
  },
  handler: async (ctx, args) => {
    const user = await requireRole(ctx, "admin");
    const upload = await ctx.db.get(args.uploadId);

    if (
      !(
        upload &&
        upload.ownerUserId === user._id &&
        upload.status === "pending"
      )
    ) {
      throw new Error("Attachment upload is not available");
    }

    const [metadata, existing] = await Promise.all([
      ctx.db.system.get("_storage", args.storageId),
      ctx.db
        .query("workbenchUploads")
        .withIndex("by_storageId", (q) => q.eq("storageId", args.storageId))
        .unique(),
    ]);

    if (existing) {
      throw new Error("Attachment storage object has already been claimed");
    }

    if (
      !(
        metadata &&
        metadata._creationTime >= upload.createdAt &&
        metadata.size === upload.size &&
        metadata.size <= WORKBENCH_LIMITS.attachmentBytes &&
        (!metadata.contentType || metadata.contentType === upload.contentType)
      )
    ) {
      throw new Error("Uploaded attachment does not match its reservation");
    }

    await ctx.db.patch(args.uploadId, {
      status: "ready",
      storageId: args.storageId,
    });

    return { uploadId: args.uploadId };
  },
});
