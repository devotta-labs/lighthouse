import { z } from "zod";

export const CODEX_LOGIN_TIMEOUT_MS = 15 * 60 * 1000;

export const codexCredentialName = z.string().trim().min(1).max(100);

const managedAuth = z.object({
  auth_mode: z.literal("chatgpt"),
  OPENAI_API_KEY: z.null().optional(),
  tokens: z.object({
    access_token: z.string().min(1),
    id_token: z.string().min(1),
    refresh_token: z.string().min(1),
  }),
});

export function assertManagedCodexAuth(authJson: string): void {
  try {
    managedAuth.parse(JSON.parse(authJson));
  } catch {
    // Never include token values or the parser's input in an error response.
    // biome-ignore lint/style/useErrorCause: Parser errors can contain credentials.
    throw new Error(
      "Sign in with ChatGPT to create a managed Codex credential."
    );
  }
}

export const codexLoginStatus = z.discriminatedUnion("status", [
  z.object({ status: z.literal("starting") }),
  z.object({
    status: z.literal("awaitingSignIn"),
    userCode: z.string().min(1).max(100),
    verificationUrl: z.literal("https://auth.openai.com/codex/device"),
  }),
  z.object({
    status: z.literal("authenticated"),
    email: z.string().nullable(),
    planType: z.string(),
  }),
  z.object({ status: z.literal("failed") }),
]);

export type CodexLoginProgress =
  | Exclude<z.infer<typeof codexLoginStatus>, { status: "authenticated" }>
  | { status: "completed" | "cancelled" | "expired" };

export function codexLoginSandboxName(loginId: string): string {
  return `codex-login-${loginId}`;
}
