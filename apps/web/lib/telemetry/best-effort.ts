/** Bound telemetry latency and keep monitoring failures from changing run outcomes. */
export async function bestEffort<T>(
  operation: () => Promise<T>,
  timeoutMs = 2000
): Promise<T | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(),
      new Promise<undefined>((resolve) => {
        timer = setTimeout(() => resolve(undefined), timeoutMs);
      }),
    ]);
  } catch {
  } finally {
    clearTimeout(timer);
  }
}
