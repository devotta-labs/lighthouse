import { createHmac, timingSafeEqual } from "node:crypto";

import { eq, inArray } from "drizzle-orm";

import type { Db } from "./db/client";
import { files } from "./db/schema";

const UPLOAD_TOKEN_TTL_MS = 60 * 60 * 1000;

const siteUrl = () => process.env.SITE_URL ?? "http://localhost:3000";

const uploadSecret = () => {
  const secret = process.env.BETTER_AUTH_SECRET;

  if (!secret) {
    throw new Error("BETTER_AUTH_SECRET is not configured");
  }

  return secret;
};

export const fileUrl = (storageId: string): string =>
  new URL(`/api/files/${storageId}`, siteUrl()).toString();

export const storeFile = async (
  db: Db,
  data: Uint8Array,
  contentType: string
): Promise<string> => {
  const [file] = await db
    .insert(files)
    .values({
      contentType: contentType || "application/octet-stream",
      data: Buffer.from(data),
      size: data.byteLength,
    })
    .returning({ id: files.id });

  if (!file) {
    throw new Error("Could not store file");
  }

  return file.id;
};

export const getFile = async (db: Db, storageId: string) => {
  const [file] = await db
    .select()
    .from(files)
    .where(eq(files.id, storageId))
    .limit(1);

  return file ?? null;
};

export const getFileMetadata = async (db: Db, storageId: string) => {
  const [file] = await db
    .select({
      contentType: files.contentType,
      id: files.id,
      size: files.size,
    })
    .from(files)
    .where(eq(files.id, storageId))
    .limit(1);

  return file ?? null;
};

export const deleteFile = async (db: Db, storageId: string) => {
  await db.delete(files).where(eq(files.id, storageId));
};

export const deleteFiles = async (db: Db, storageIds: readonly string[]) => {
  if (storageIds.length === 0) {
    return;
  }

  await db.delete(files).where(inArray(files.id, [...storageIds]));
};

const sign = (expiresAt: number) =>
  createHmac("sha256", uploadSecret())
    .update(`upload:${expiresAt}`)
    .digest("base64url");

export const generateUploadUrl = (): string => {
  const expiresAt = Date.now() + UPLOAD_TOKEN_TTL_MS;
  const url = new URL("/api/files/upload", siteUrl());

  url.searchParams.set("expires", String(expiresAt));
  url.searchParams.set("signature", sign(expiresAt));

  return url.toString();
};

export const verifyUploadUrl = (url: URL): boolean => {
  const expiresAt = Number(url.searchParams.get("expires"));
  const signature = url.searchParams.get("signature") ?? "";

  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return false;
  }

  const expected = Buffer.from(sign(expiresAt));
  const actual = Buffer.from(signature);

  return expected.length === actual.length && timingSafeEqual(expected, actual);
};
