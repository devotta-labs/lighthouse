"use client";

import type { AuthClient } from "@convex-dev/better-auth/react";

import { authClient } from "@/lib/auth-client";

type SessionResult = ReturnType<typeof authClient.useSession>;
type Session = NonNullable<SessionResult["data"]>;

interface TokenResult {
  data?: { token?: string | null } | null;
  error?: { status?: number } | null;
}

type FetchToken = (options?: unknown) => Promise<TokenResult>;

const UNAUTHORIZED = 401;

/**
 * Retries for the short-lived Convex JWT mint endpoint. A single failed call
 * reads as "signed out" upstream; a brief retry absorbs cold starts and
 * network blips. The endpoint is only hit on (re)authentication boundaries,
 * so the extra calls are rare.
 */
const TOKEN_RETRY_DELAYS_MS = [400, 1200] as const;

let lastGoodSession: Session | null = null;

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

export const isTransientSessionFailure = (result: {
  data: unknown;
  error: { status?: number } | null;
}): boolean =>
  result.data === null &&
  result.error !== null &&
  result.error.status !== UNAUTHORIZED;

export async function withTokenRetry(
  fetchToken: () => Promise<TokenResult>,
  delaysMs: readonly number[] = TOKEN_RETRY_DELAYS_MS
): Promise<TokenResult> {
  let result = await fetchToken();
  let attempt = 0;
  while (
    !result?.data?.token &&
    result?.error !== null &&
    result?.error !== undefined &&
    result.error.status !== UNAUTHORIZED &&
    attempt < delaysMs.length
  ) {
    await sleep(delaysMs[attempt] ?? 0);
    attempt += 1;
    result = await fetchToken();
  }
  return result;
}

const requestConvexToken = authClient.convex.token as unknown as FetchToken;

const fetchConvexToken = (options?: unknown): Promise<TokenResult> =>
  withTokenRetry(() => requestConvexToken(options));

const convexProxy = new Proxy(authClient.convex, {
  get: (target, prop) =>
    prop === "token" ? fetchConvexToken : Reflect.get(target, prop),
});

/**
 * `authClient.useSession` that does not collapse to signed-out on a failed
 * `/get-session` request. The session atom reports a transient failure as
 * `data: null` plus `error`; only a null result with no error, or a 401,
 * means the user is actually signed out. On a transient failure this returns
 * the last good session when one exists, or stays pending so callers wait for
 * the next fetch instead of treating the blip as a logout.
 * https://github.com/get-convex/better-auth/issues/408
 */
export function useResilientSession(): SessionResult {
  const result = authClient.useSession();
  if (result.data) {
    lastGoodSession = result.data;
  } else if (
    !(result.isPending || result.isRefetching) &&
    (result.error === null || result.error.status === UNAUTHORIZED)
  ) {
    // Completed reads that are signed out or revoked retire the snapshot so a
    // later transient failure can't resurrect a session the user left.
    lastGoodSession = null;
  }
  if (!isTransientSessionFailure(result)) {
    return result;
  }
  if (lastGoodSession) {
    return { ...result, data: lastGoodSession };
  }
  return { ...result, isPending: true };
}

/**
 * `authClient` for `ConvexBetterAuthProvider`: identical API, but session
 * reads stay sticky through transient failures and the Convex token endpoint
 * retries briefly instead of resolving "no token" on a single blip — both of
 * which the upstream provider otherwise turns into a full sign-out.
 */
export const resilientAuthClient = new Proxy(authClient, {
  get: (target, prop) => {
    if (prop === "useSession") {
      return useResilientSession;
    }
    if (prop === "convex") {
      return convexProxy;
    }
    return Reflect.get(target, prop);
  },
}) as unknown as AuthClient;
