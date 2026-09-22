export interface BoardParticipant {
  name: string | null;
  userId: string;
}

export interface DisplayParticipant {
  initials: string;
  name: string;
  userId: string;
}

export const MAX_VISIBLE_PARTICIPANTS = 2;

export const UNKNOWN_PARTICIPANT_NAME = "Unknown user";

const UNKNOWN_PARTICIPANT_INITIALS = "?";

const WHITESPACE = /\s+/u;

const firstLetter = (word: string | undefined): string =>
  [...(word ?? "")][0] ?? "";

export const participantInitials = (name: string): string => {
  const words = name.trim().split(WHITESPACE).filter(Boolean);

  if (words.length === 0) {
    return UNKNOWN_PARTICIPANT_INITIALS;
  }

  const last = words.length > 1 ? firstLetter(words.at(-1)) : "";
  const initials = `${firstLetter(words[0])}${last}`.toUpperCase();

  return initials || UNKNOWN_PARTICIPANT_INITIALS;
};

export const toDisplayParticipant = (
  participant: BoardParticipant
): DisplayParticipant => {
  const name = participant.name?.trim();

  if (!name) {
    return {
      initials: UNKNOWN_PARTICIPANT_INITIALS,
      name: UNKNOWN_PARTICIPANT_NAME,
      userId: participant.userId,
    };
  }

  return {
    initials: participantInitials(name),
    name,
    userId: participant.userId,
  };
};

export const splitParticipants = (
  participants: BoardParticipant[]
): SplitParticipantsResult => {
  const displayed = participants.map(toDisplayParticipant);

  return {
    hidden: displayed.slice(MAX_VISIBLE_PARTICIPANTS),
    visible: displayed.slice(0, MAX_VISIBLE_PARTICIPANTS),
  };
};

interface SplitParticipantsResult {
  hidden: DisplayParticipant[];
  visible: DisplayParticipant[];
}
