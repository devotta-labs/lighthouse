"use server";

import {
  CODEX_LOGIN_AUTH_FILE,
  CODEX_LOGIN_STATUS_FILE,
  createCodexLoginSandbox,
  deleteCodexLoginSandbox,
  getCodexLoginSandbox,
} from "@workspace/agent-runtime/codex-login";
import {
  CODEX_LOGIN_TIMEOUT_MS,
  type CodexLoginProgress,
  codexCredentialName,
  codexLoginSandboxName,
  codexLoginStatus,
} from "@workspace/backend/codex-sign-in";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { fetchAuthMutation, fetchAuthQuery } from "@/lib/auth-server";

function poolSecret(): string {
  const secret = process.env.CODEX_CREDENTIAL_POOL_SECRET;
  if (!secret) {
    throw new Error(
      "CODEX_CREDENTIAL_POOL_SECRET is not configured on the server."
    );
  }
  return secret;
}

export async function startCodexSignIn(name: string): Promise<void> {
  // Convex verifies the current admin session before any sandbox is created.
  const loginId = await fetchAuthMutation(api.codexCredentials.beginLogin, {
    name: codexCredentialName.parse(name),
    secret: poolSecret(),
  });
  const sandboxName = codexLoginSandboxName(loginId);
  try {
    await createCodexLoginSandbox({
      name: sandboxName,
      timeout: CODEX_LOGIN_TIMEOUT_MS,
    });
    const login = await fetchAuthQuery(api.codexCredentials.getLogin, {
      loginId,
    });
    if (login.status !== "pending") {
      await deleteCodexLoginSandbox(sandboxName);
    }
  } catch (error) {
    await fetchAuthMutation(api.codexCredentials.finishLogin, {
      loginId,
      status: "failed",
    });
    await deleteCodexLoginSandbox(sandboxName);
    throw new Error(
      "Could not start ChatGPT sign-in. Check the sandbox configuration and try again.",
      { cause: error }
    );
  }
}

export async function cancelCodexSignIn(
  loginId: Id<"codexLogins">
): Promise<void> {
  await fetchAuthMutation(api.codexCredentials.finishLogin, {
    loginId,
    status: "cancelled",
  });
  await deleteCodexLoginSandbox(codexLoginSandboxName(loginId));
}

export async function pollCodexSignIn(
  loginId: Id<"codexLogins">
): Promise<CodexLoginProgress> {
  // Lookup enforces both the current admin role and ownership of the attempt.
  const login = await fetchAuthQuery(api.codexCredentials.getLogin, {
    loginId,
  });
  const sandboxName = codexLoginSandboxName(loginId);
  if (login.status !== "pending") {
    await deleteCodexLoginSandbox(sandboxName);
    return { status: login.status };
  }
  if (login.expiresAt <= Date.now()) {
    await fetchAuthMutation(api.codexCredentials.finishLogin, {
      loginId,
      status: "failed",
    });
    await deleteCodexLoginSandbox(sandboxName);
    return { status: "expired" };
  }
  const sandbox = await getCodexLoginSandbox(sandboxName);
  const statusFile = await sandbox.readFileToBuffer({
    path: CODEX_LOGIN_STATUS_FILE,
  });
  if (!statusFile) {
    return { status: "starting" };
  }
  const progress = codexLoginStatus.parse(
    JSON.parse(statusFile.toString("utf8"))
  );
  if (progress.status === "failed") {
    await fetchAuthMutation(api.codexCredentials.finishLogin, {
      loginId,
      status: "failed",
    });
    await sandbox.delete();
  }
  if (progress.status !== "authenticated") {
    return progress;
  }
  const authFile = await sandbox.readFileToBuffer({
    path: CODEX_LOGIN_AUTH_FILE,
  });
  if (!authFile) {
    throw new Error("Codex did not save the sign-in. Cancel and try again.");
  }
  await fetchAuthMutation(api.codexCredentials.completeLogin, {
    authJson: authFile.toString("utf8"),
    email: progress.email,
    loginId,
    planType: progress.planType,
    secret: poolSecret(),
  });
  await sandbox.delete();
  return { status: "completed" };
}
