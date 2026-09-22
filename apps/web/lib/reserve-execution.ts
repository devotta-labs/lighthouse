import type {
  CodexCredentialPool,
  CredentialLeaseRunId,
} from "@workspace/backend/client";
import { FatalError } from "workflow";

import { codexCredentialPool } from "@/lib/service-caller";

type Claim = "claimed" | "at_capacity" | "not_queued";

export const reserveExecution = async ({
  runId,
  needsCredential,
  inactiveMessage,
  claim,
  isActive,
  createPool = codexCredentialPool,
}: {
  runId: CredentialLeaseRunId;
  needsCredential: boolean;
  inactiveMessage: string;
  claim: () => Promise<Claim>;
  isActive: () => Promise<boolean>;
  createPool?: () => Pick<CodexCredentialPool, "acquire" | "release">;
}): Promise<boolean> => {
  const resolveClaim = (claimResult: Claim) => {
    if (claimResult === "not_queued") {
      throw new FatalError(inactiveMessage);
    }

    return claimResult === "claimed";
  };

  if (!needsCredential) {
    return resolveClaim(await claim());
  }

  let pool: ReturnType<typeof createPool>;

  try {
    pool = createPool();
  } catch (error) {
    const fatalError = new FatalError(
      error instanceof Error ? error.message : String(error)
    );

    fatalError.cause = error;
    throw fatalError;
  }

  const credential = await pool.acquire(runId);

  if (!credential) {
    if (!(await isActive())) {
      throw new FatalError(inactiveMessage);
    }

    return false;
  }

  let result: Claim;

  try {
    result = await claim();
  } catch (error) {
    try {
      await pool.release(runId, credential);
    } catch {
      // Cleanup is best effort; the caller handles the primary failure.
    }

    throw error;
  }

  if (result !== "claimed") {
    await pool.release(runId, credential);
  }

  return resolveClaim(result);
};
