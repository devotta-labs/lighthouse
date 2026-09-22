import { getDb } from "@workspace/backend/db";
import { storeFile, verifyUploadUrl } from "@workspace/backend/storage";

export const POST = async (request: Request) => {
  if (!verifyUploadUrl(new URL(request.url))) {
    return Response.json({ error: "Upload URL expired" }, { status: 403 });
  }

  const storageId = await storeFile(
    getDb(),
    new Uint8Array(await request.arrayBuffer()),
    request.headers.get("Content-Type") ?? "application/octet-stream"
  );

  return Response.json({ storageId });
};
