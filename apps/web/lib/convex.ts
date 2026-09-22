import {
  createCodexCredentialPool,
  createConvexClient,
} from "@workspace/backend/client";

import { getConvexUrl } from "@/lib/convex-url";

export const convexClient = (authToken?: string) =>
  createConvexClient(getConvexUrl(), authToken);

export const codexCredentialPool = () => {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }

  return createCodexCredentialPool(convexClient(), secret);
};
