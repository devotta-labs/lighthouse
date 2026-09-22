import { getDb } from "@workspace/backend/db";
import { getFile } from "@workspace/backend/storage";
import { z } from "zod";

const storageIdSchema = z.uuid();

export const GET = async (
  _request: Request,
  { params }: { params: Promise<{ storageId: string }> }
) => {
  const { storageId } = await params;
  const parsed = storageIdSchema.safeParse(storageId);

  if (!parsed.success) {
    return new Response("Not found", { status: 404 });
  }

  const file = await getFile(getDb(), parsed.data);

  if (!file) {
    return new Response("Not found", { status: 404 });
  }

  return new Response(new Uint8Array(file.data), {
    headers: {
      "Cache-Control": "private, max-age=31536000, immutable",
      "Content-Length": String(file.size),
      "Content-Type": file.contentType,
    },
  });
};
