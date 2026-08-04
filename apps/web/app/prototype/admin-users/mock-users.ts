"use client";

import { useCallback, useState } from "react";

export type Role = "admin" | "user";

export interface MockUser {
  email: string;
  id: string;
  joinedAt: string;
  name: string;
  role: Role;
}

export interface MockInvite {
  email: string;
  expiresAt: string;
  id: string;
  url: string;
}

const INITIAL_USERS: MockUser[] = [
  {
    id: "u1",
    name: "Eirik Haugstulen",
    email: "eirik@dhis2.org",
    role: "admin",
    joinedAt: "Feb 2026",
  },
  {
    id: "u2",
    name: "Nora Berg",
    email: "nora@dhis2.org",
    role: "user",
    joinedAt: "Mar 2026",
  },
  {
    id: "u3",
    name: "Jonas Lie",
    email: "jonas@dhis2.org",
    role: "user",
    joinedAt: "Apr 2026",
  },
  {
    id: "u4",
    name: "Amina Diallo",
    email: "amina@dhis2.org",
    role: "user",
    joinedAt: "May 2026",
  },
  {
    id: "u5",
    name: "Tomás Silva",
    email: "tomas@dhis2.org",
    role: "user",
    joinedAt: "Jun 2026",
  },
];

const INITIAL_INVITES: MockInvite[] = [
  {
    id: "i1",
    email: "kari.nordmann@dhis2.org",
    url: "https://factory.dhis2.org/invite/seeded1a2b3c4d5e6f",
    expiresAt: "Expires in 5 days",
  },
];

export function useAdminUsersMock() {
  const [users, setUsers] = useState(INITIAL_USERS);
  const [invites, setInvites] = useState(INITIAL_INVITES);

  const adminCount = users.filter((u) => u.role === "admin").length;

  const isLastAdmin = useCallback(
    (userId: string) => {
      const user = users.find((u) => u.id === userId);
      const admins = users.filter((u) => u.role === "admin").length;
      return user?.role === "admin" && admins === 1;
    },
    [users]
  );

  const changeRole = useCallback(
    (userId: string, role: Role) => {
      if (role === "user" && isLastAdmin(userId)) {
        return;
      }
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role } : u))
      );
    },
    [isLastAdmin]
  );

  const createInvite = useCallback((email: string): MockInvite => {
    const invite: MockInvite = {
      id: crypto.randomUUID(),
      email,
      url: `${window.location.origin}/invite/${crypto.randomUUID().replaceAll("-", "")}`,
      expiresAt: "Expires in 7 days",
    };
    setInvites((prev) => [invite, ...prev.filter((i) => i.email !== email)]);
    return invite;
  }, []);

  const revokeInvite = useCallback((inviteId: string) => {
    setInvites((prev) => prev.filter((i) => i.id !== inviteId));
  }, []);

  return {
    users,
    invites,
    adminCount,
    isLastAdmin,
    changeRole,
    createInvite,
    revokeInvite,
  };
}

export type AdminUsersMock = ReturnType<typeof useAdminUsersMock>;

export function useCopyToClipboard() {
  const [copied, setCopied] = useState(false);

  const copy = useCallback(async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }, []);

  return { copied, copy };
}
