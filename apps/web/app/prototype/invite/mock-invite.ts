export type InviteState = "valid" | "expired" | "used";

export interface MockInvite {
  email: string;
  expiresIn: string;
  invitedBy: string;
}

export const MOCK_INVITE: MockInvite = {
  email: "kari.nordmann@dhis2.org",
  expiresIn: "5 days",
  invitedBy: "Eirik Haugstulen",
};

export const INVITE_STATES: InviteState[] = ["valid", "expired", "used"];
