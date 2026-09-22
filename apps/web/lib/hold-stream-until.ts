import { setTimeout as delay } from "node:timers/promises";

const SETTLE_TIMEOUT_MS = 30_000;

const SETTLE_CHECK_INTERVAL_MS = 250;

const waitUntil = async (
  settled: () => Promise<boolean>,
  deadline: number
): Promise<void> => {
  if (Date.now() >= deadline || (await settled())) {
    return;
  }

  await delay(SETTLE_CHECK_INTERVAL_MS);
  await waitUntil(settled, deadline);
};

export const holdStreamUntil = <T>(
  stream: ReadableStream<T>,
  settled: () => Promise<boolean>
): ReadableStream<T> =>
  stream.pipeThrough(
    new TransformStream<T, T>({
      flush: async () => {
        await waitUntil(settled, Date.now() + SETTLE_TIMEOUT_MS);
      },
    })
  );
