import {
  createCodexCredentialPool,
  createConvexClient,
} from "@workspace/backend/client";

export function convexClient(authToken?: string) {
  return createConvexClient(
    process.env.CONVEX_URL ?? "http://127.0.0.1:3210",
    authToken
  );
}

export function codexCredentialPool() {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }
  return createCodexCredentialPool(convexClient(), secret);
}
