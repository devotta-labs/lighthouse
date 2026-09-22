interface Attempt {
  attempt: number;
  error?: string;
  stage: string;
  startedAt: number;
  status: string;
  stepId: string;
}

export function terminalAttemptHistory<T extends Attempt>(
  history: readonly T[],
  stage: string
): { attempts: T[]; firstFailure: T | undefined } {
  const attempts = [...history].sort(
    (left, right) =>
      left.startedAt - right.startedAt || left.attempt - right.attempt
  );
  const latest = attempts.filter((attempt) => attempt.stage === stage).at(-1);
  // An earlier slice/stage may have recovered. Only the final unfinished step
  // can explain this terminal failure; otherwise retain the workflow's error.
  const firstFailure =
    latest && latest.status !== "finished"
      ? attempts.find(
          (attempt) =>
            attempt.stepId === latest.stepId &&
            (attempt.error || attempt.status === "started")
        )
      : undefined;
  return { attempts, firstFailure };
}
