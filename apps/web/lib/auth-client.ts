import { convexClient } from "@convex-dev/better-auth/client/plugins";
import type { AuthClient } from "@convex-dev/better-auth/react";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({
  plugins: [convexClient()],
});

// @ts-expect-error @convex-dev/better-auth 0.12.5 infers useSession as never
// with Better Auth 1.6, although this is the client shape its guide creates.
export const convexBetterAuthClient: AuthClient = authClient;
