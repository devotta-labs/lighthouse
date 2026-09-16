const AUTH_READ_PATHS = new Set([
  "/api/auth/get-session",
  "/api/auth/convex/token",
]);
const RETRY_DELAYS_MS = [400, 1200] as const;

const isRetryableStatus = (status: number) =>
  status === 408 || status === 429 || (status >= 500 && status <= 599);

const sleep = (ms: number, signal?: AbortSignal | null): Promise<void> =>
  new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const onAbort = () => {
      clearTimeout(timeout);
      reject(signal?.reason);
    };
    const timeout = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal?.addEventListener("abort", onAbort, { once: true });
  });

export function createAuthFetch(
  fetchImpl: typeof fetch = fetch,
  delaysMs: readonly number[] = RETRY_DELAYS_MS
): typeof fetch {
  return async (input, init) => {
    const request = input instanceof Request ? input : undefined;
    const method = (init?.method ?? request?.method ?? "GET").toUpperCase();
    const { pathname } = new URL(
      request?.url ?? input.toString(),
      "http://localhost"
    );
    if (method !== "GET" || !AUTH_READ_PATHS.has(pathname)) {
      return fetchImpl(input, init);
    }

    const signal = init?.signal === undefined ? request?.signal : init.signal;
    for (let attempt = 0; ; attempt += 1) {
      signal?.throwIfAborted();
      const delay = delaysMs[attempt];
      try {
        const response = await fetchImpl(input, init);
        if (!isRetryableStatus(response.status) || delay === undefined) {
          return response;
        }
        await response.body?.cancel();
      } catch (error) {
        if (
          signal?.aborted ||
          !(error instanceof TypeError) ||
          delay === undefined
        ) {
          throw error;
        }
      }
      await sleep(delay, signal);
    }
  };
}
