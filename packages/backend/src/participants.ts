export interface AttributableRun {
  startedByUserId?: string;
  status: "queued" | "running" | "cancelling" | "succeeded" | "failed";
}

export interface Participant {
  name: string | null;
  userId: string;
}

/**
 * Distinct user IDs that started a run for a ticket, ordered by the runs they
 * are given in (newest activity first).
 */
export function participantUserIdsFromRuns(
  runsNewestFirst: AttributableRun[]
): string[] {
  const userIds: string[] = [];
  const seen = new Set<string>();
  for (const run of runsNewestFirst) {
    const userId = run.startedByUserId;
    if (!userId || seen.has(userId)) {
      continue;
    }
    seen.add(userId);
    userIds.push(userId);
  }
  return userIds;
}

export function toParticipants(
  userIds: string[],
  nameByUserId: Map<string, string>
): Participant[] {
  return userIds.map((userId) => ({
    name: nameByUserId.get(userId) ?? null,
    userId,
  }));
}
