import { z } from "zod";

export type TableName =
  | "artifacts"
  | "codexCredentials"
  | "databases"
  | "files"
  | "harnessFeedback"
  | "invites"
  | "tickets"
  | "triageRuns"
  | "workbenchRuns"
  | "workbenchTurns"
  | "workbenchUploads"
  | "_storage";

export const idSchema = (_table: TableName) =>
  z.uuid({ error: "ID is required" });

export const storageUploadResponseSchema = z.object({
  storageId: idSchema("_storage"),
});

export const artifactUploadResponseSchema = z.object({
  artifactId: idSchema("artifacts"),
});

export const errorResponseSchema = z.object({ error: z.string() });

export const responseError = async (response: Response, fallback: string) => {
  const parsed = errorResponseSchema.safeParse(
    await (async () => {
      try {
        return await response.json();
      } catch {
        return null;
      }
    })()
  );

  return parsed.success ? parsed.data.error : fallback;
};
