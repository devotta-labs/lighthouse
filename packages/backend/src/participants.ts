export interface Participant {
  name: string | null;
  userId: string;
}

export const MAX_PARTICIPANTS_PER_TICKET = 50;

export function recordParticipantUserId(
  existingUserIds: string[] | undefined,
  userId: string | undefined
): string[] {
  const userIds = existingUserIds ?? [];
  if (!userId) {
    return userIds;
  }
  return [userId, ...userIds.filter((existing) => existing !== userId)].slice(
    0,
    MAX_PARTICIPANTS_PER_TICKET
  );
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
