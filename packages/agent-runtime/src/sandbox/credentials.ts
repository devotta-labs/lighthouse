import { z } from "zod";

const requiredCredential = (name: string) => {
  const error = `${name} is required for Vercel Sandbox access-token authentication.`;

  return z.string({ error }).trim().min(1, { error });
};

export const vercelAuthSchema = z
  .object({
    VERCEL_PROJECT_ID: requiredCredential("VERCEL_PROJECT_ID"),
    VERCEL_TEAM_ID: requiredCredential("VERCEL_TEAM_ID"),
    VERCEL_TOKEN: requiredCredential("VERCEL_TOKEN"),
  })
  .transform(({ VERCEL_TOKEN, VERCEL_TEAM_ID, VERCEL_PROJECT_ID }) => ({
    projectId: VERCEL_PROJECT_ID,
    teamId: VERCEL_TEAM_ID,
    token: VERCEL_TOKEN,
  }));

export type VercelAuth = z.output<typeof vercelAuthSchema>;

type VercelSandboxEnvironment = Readonly<Record<string, string | undefined>>;

export class VercelAuthError extends Error {
  constructor(messages: readonly string[]) {
    super(messages.join(" "));
    this.name = "VercelAuthError";
  }
}

export const getVercelAuth = (
  env: VercelSandboxEnvironment = process.env
): VercelAuth => {
  const result = vercelAuthSchema.safeParse(env);

  if (!result.success) {
    throw new VercelAuthError(
      result.error.issues.map((issue) => issue.message)
    );
  }

  return result.data;
};

export const assertVercelAuth = (
  env: VercelSandboxEnvironment = process.env
): void => {
  getVercelAuth(env);
};
