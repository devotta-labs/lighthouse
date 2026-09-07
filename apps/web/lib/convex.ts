import {
  createCodexCredentialPool,
  createConvexClient,
} from "@workspace/backend/client";

import { getConvexUrl } from "@/lib/convex-url";

export function convexClient(authToken?: string) {
  return createConvexClient(getConvexUrl(), authToken);
}

export function codexCredentialPool() {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }
  return createCodexCredentialPool(convexClient(), secret);
}
