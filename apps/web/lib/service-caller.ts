import { createCodexCredentialPool } from "@workspace/backend/client";
import { createCaller } from "@workspace/backend/trpc";
import { createServiceContext } from "@workspace/backend/trpc/init";

export const serviceCaller = () => createCaller(createServiceContext());

export const codexCredentialPool = () => {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;

  if (!secret) {
    throw new Error("CODEX_CREDENTIAL_POOL_SECRET is not configured");
  }

  return createCodexCredentialPool(serviceCaller(), secret);
};
