"use client";

import {
  CheckIcon,
  CopyIcon,
  UserPlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import { Separator } from "@workspace/ui/components/separator";
import { useState } from "react";
import {
  type AdminUsersMock,
  type MockInvite,
  type MockUser,
  useCopyToClipboard,
} from "./mock-users";

type Selection = { kind: "user"; id: string } | { kind: "invite" };

export function VariantB({ mock }: { mock: AdminUsersMock }) {
  const [selection, setSelection] = useState<Selection>(() => {
    const first = mock.users[0];
    return first ? { kind: "user", id: first.id } : { kind: "invite" };
  });

  const selectedUser =
    selection.kind === "user"
      ? mock.users.find((u) => u.id === selection.id)
      : undefined;

  return (
    <div className="flex h-full min-h-0 border">
      <aside className="flex w-72 shrink-0 flex-col border-r">
        <div className="flex items-center justify-between border-b px-3 py-2">
          <span className="font-semibold text-xs">
            Members ({mock.users.length})
          </span>
          <Button
            onClick={() => setSelection({ kind: "invite" })}
            size="sm"
            variant={selection.kind === "invite" ? "default" : "outline"}
          >
            <UserPlusIcon />
            Invite
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto">
          {mock.users.map((user) => {
            const isActive =
              selection.kind === "user" && selection.id === user.id;
            return (
              <button
                className={`flex w-full items-center gap-2 px-3 py-2 text-left transition-colors ${
                  isActive ? "bg-muted" : "hover:bg-muted/50"
                }`}
                key={user.id}
                onClick={() => setSelection({ kind: "user", id: user.id })}
                type="button"
              >
                <span className="flex size-7 shrink-0 items-center justify-center bg-sidebar-accent font-semibold text-[10px]">
                  {user.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs">{user.name}</span>
                  <span className="block truncate text-[10px] text-muted-foreground">
                    {user.email}
                  </span>
                </span>
                <RoleChip role={user.role} />
              </button>
            );
          })}
          {mock.invites.length > 0 && (
            <div className="border-t">
              <p className="px-3 pt-2 pb-1 font-medium text-[10px] text-muted-foreground uppercase">
                Pending invites
              </p>
              {mock.invites.map((invite) => (
                <div
                  className="flex items-center gap-2 px-3 py-1.5"
                  key={invite.id}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-muted-foreground text-xs">
                      {invite.email}
                    </span>
                    <span className="block text-[10px] text-muted-foreground/70">
                      {invite.expiresAt}
                    </span>
                  </span>
                  <Button
                    aria-label={`Revoke invite for ${invite.email}`}
                    onClick={() => mock.revokeInvite(invite.id)}
                    size="icon-xs"
                    variant="ghost"
                  >
                    <XIcon />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto p-6">
        {selection.kind === "invite" && (
          <InvitePane createInvite={mock.createInvite} />
        )}
        {selectedUser && (
          <UserDetail
            isLastAdmin={mock.isLastAdmin(selectedUser.id)}
            onChangeRole={mock.changeRole}
            user={selectedUser}
          />
        )}
      </main>
    </div>
  );
}

function RoleChip({ role }: { role: MockUser["role"] }) {
  if (role === "admin") {
    return (
      <span className="shrink-0 bg-primary/10 px-1.5 py-0.5 font-medium text-[10px] text-primary uppercase">
        admin
      </span>
    );
  }
  return (
    <span className="shrink-0 bg-muted px-1.5 py-0.5 font-medium text-[10px] text-muted-foreground uppercase">
      user
    </span>
  );
}

function UserDetail({
  user,
  isLastAdmin,
  onChangeRole,
}: {
  user: MockUser;
  isLastAdmin: boolean;
  onChangeRole: AdminUsersMock["changeRole"];
}) {
  return (
    <div className="flex max-w-lg flex-col gap-5">
      <div className="flex items-center gap-3">
        <span className="flex size-12 items-center justify-center bg-sidebar-accent font-semibold text-sm">
          {user.name.slice(0, 1).toUpperCase()}
        </span>
        <div>
          <h1 className="font-semibold text-base">{user.name}</h1>
          <p className="text-muted-foreground text-xs">{user.email}</p>
        </div>
      </div>
      <Separator />
      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-sm">Role</h2>
        <div className="flex">
          <Button
            className="border-r-0"
            onClick={() => onChangeRole(user.id, "admin")}
            variant={user.role === "admin" ? "default" : "outline"}
          >
            Admin
          </Button>
          <Button
            disabled={isLastAdmin}
            onClick={() => onChangeRole(user.id, "user")}
            variant={user.role === "user" ? "default" : "outline"}
          >
            User
          </Button>
        </div>
        {isLastAdmin && (
          <p className="text-muted-foreground text-xs">
            {user.name} is the only admin. Promote someone else before demoting
            them.
          </p>
        )}
      </div>
      <Separator />
      <p className="text-muted-foreground text-xs">Joined {user.joinedAt}</p>
    </div>
  );
}

function InvitePane({
  createInvite,
}: {
  createInvite: (email: string) => MockInvite;
}) {
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<MockInvite | null>(null);
  const { copied, copy } = useCopyToClipboard();

  return (
    <div className="flex max-w-lg flex-col gap-4">
      <div>
        <h1 className="font-semibold text-base">Invite a new user</h1>
        <p className="text-muted-foreground text-xs">
          Generate a one-time link and share it over Slack. The invitee sets
          their own password. Links expire after 7 days.
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="invite-email-b">Email</Label>
        <div className="flex items-center gap-2">
          <Input
            id="invite-email-b"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="teammate@dhis2.org"
            type="email"
            value={email}
          />
          <Button
            disabled={!email.includes("@")}
            onClick={() => setInvite(createInvite(email))}
          >
            Generate link
          </Button>
        </div>
      </div>
      {invite && (
        <div className="flex flex-col gap-2 border bg-muted/30 p-3">
          <span className="font-medium text-xs">
            Invite link for {invite.email}
          </span>
          <div className="flex items-center gap-2">
            <Input readOnly value={invite.url} />
            <Button onClick={() => copy(invite.url)} variant="outline">
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <span className="text-[10px] text-muted-foreground">
            One-time use · {invite.expiresAt.toLowerCase()}
          </span>
        </div>
      )}
    </div>
  );
}
