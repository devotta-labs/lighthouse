import { zid } from "convex-helpers/server/zod4";
import { z } from "zod";

import type { TableNames } from "../convex/_generated/dataModel";

// HTTP carries IDs as strings. Convex's v.id validates table membership when
// the parsed ID reaches a query or mutation.
export const idSchema = <Table extends TableNames | "_storage">(table: Table) =>
  zid(table).refine((value) => value.length > 0, "ID is required");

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
