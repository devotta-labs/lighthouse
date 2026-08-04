"use client";

import {
  CaretDownIcon,
  CheckIcon,
  CopyIcon,
  XIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { useState } from "react";
import {
  type AdminUsersMock,
  type MockInvite,
  type Role,
  useCopyToClipboard,
} from "./mock-users";

export function VariantC({ mock }: { mock: AdminUsersMock }) {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 py-4">
      <div>
        <h1 className="font-semibold text-lg">People</h1>
        <p className="text-muted-foreground text-xs">
          Manage who has access and their roles.
        </p>
      </div>

      <InviteSection createInvite={mock.createInvite} />

      {mock.invites.length > 0 && (
        <section className="flex flex-col gap-1">
          <h2 className="font-semibold text-sm">Pending invites</h2>
          <div className="divide-y border">
            {mock.invites.map((invite) => (
              <PendingInviteRow
                invite={invite}
                key={invite.id}
                onRevoke={mock.revokeInvite}
              />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-1">
        <h2 className="font-semibold text-sm">Members</h2>
        <div className="divide-y border">
          {mock.users.map((user) => (
            <div className="flex items-center gap-3 p-3" key={user.id}>
              <span className="flex size-8 shrink-0 items-center justify-center bg-sidebar-accent font-semibold text-xs">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium text-xs">{user.name}</p>
                <p className="truncate text-[10px] text-muted-foreground">
                  {user.email} · Joined {user.joinedAt}
                </p>
              </div>
              {mock.isLastAdmin(user.id) ? (
                <Tooltip>
                  <TooltipTrigger render={<span className="inline-flex" />}>
                    <RoleMenu
                      disabled
                      onChangeRole={(role) => mock.changeRole(user.id, role)}
                      role={user.role}
                      userName={user.name}
                    />
                  </TooltipTrigger>
                  <TooltipContent side="left">
                    The only admin can't be demoted. Promote someone else first.
                  </TooltipContent>
                </Tooltip>
              ) : (
                <RoleMenu
                  disabled={false}
                  onChangeRole={(role) => mock.changeRole(user.id, role)}
                  role={user.role}
                  userName={user.name}
                />
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

function RoleMenu({
  role,
  userName,
  disabled,
  onChangeRole,
}: {
  role: Role;
  userName: string;
  disabled: boolean;
  onChangeRole: (role: Role) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            aria-label={`Change role for ${userName}`}
            disabled={disabled}
            size="sm"
            variant="outline"
          />
        }
      >
        {role}
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuRadioGroup
          onValueChange={(value) => onChangeRole(value as Role)}
          value={role}
        >
          <DropdownMenuRadioItem value="admin">admin</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="user">user</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function PendingInviteRow({
  invite,
  onRevoke,
}: {
  invite: MockInvite;
  onRevoke: (inviteId: string) => void;
}) {
  const { copied, copy } = useCopyToClipboard();

  return (
    <div className="flex items-center gap-3 p-3">
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium text-xs">{invite.email}</p>
        <p className="text-[10px] text-muted-foreground">
          {invite.expiresAt} · one-time use
        </p>
      </div>
      <Button onClick={() => copy(invite.url)} size="sm" variant="outline">
        {copied ? <CheckIcon /> : <CopyIcon />}
        {copied ? "Copied" : "Copy link"}
      </Button>
      <Button
        aria-label={`Revoke invite for ${invite.email}`}
        onClick={() => onRevoke(invite.id)}
        size="icon-sm"
        variant="ghost"
      >
        <XIcon />
      </Button>
    </div>
  );
}

function InviteSection({
  createInvite,
}: {
  createInvite: (email: string) => MockInvite;
}) {
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<MockInvite | null>(null);
  const { copied, copy } = useCopyToClipboard();

  const generate = () => {
    setInvite(createInvite(email));
    setEmail("");
  };

  return (
    <section className="flex flex-col gap-3 border bg-muted/20 p-4">
      <div>
        <h2 className="font-semibold text-sm">Invite a teammate</h2>
        <p className="text-muted-foreground text-xs">
          Creates a one-time invite link. The invitee sets their own password.
          Links expire after 7 days.
        </p>
      </div>
      <div className="flex items-end gap-2">
        <div className="flex flex-1 flex-col gap-1.5">
          <Label htmlFor="invite-email-c">Email</Label>
          <Input
            id="invite-email-c"
            onChange={(event) => setEmail(event.target.value)}
            placeholder="teammate@dhis2.org"
            type="email"
            value={email}
          />
        </div>
        <Button disabled={!email.includes("@")} onClick={generate}>
          Create invite link
        </Button>
      </div>
      <Dialog
        onOpenChange={(open) => {
          if (!open) {
            setInvite(null);
          }
        }}
        open={invite !== null}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Invite link created</DialogTitle>
            <DialogDescription>
              Share this one-time link with {invite?.email ?? "the invitee"}. It
              expires after 7 days.
            </DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2">
            <Input
              aria-label={`Invite link for ${invite?.email ?? "the invitee"}`}
              readOnly
              value={invite?.url ?? ""}
            />
            <Button
              onClick={() => invite && copy(invite.url)}
              variant="outline"
            >
              {copied ? <CheckIcon /> : <CopyIcon />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
          <DialogFooter>
            <Button onClick={() => setInvite(null)} variant="outline">
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
