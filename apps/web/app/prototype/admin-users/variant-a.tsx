"use client";

import {
  CheckIcon,
  CopyIcon,
  UserPlusIcon,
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
import { Input } from "@workspace/ui/components/input";
import { Label } from "@workspace/ui/components/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@workspace/ui/components/table";
import { useState } from "react";
import {
  type AdminUsersMock,
  type MockInvite,
  type Role,
  useCopyToClipboard,
} from "./mock-users";

export function VariantA({ mock }: { mock: AdminUsersMock }) {
  const [inviteOpen, setInviteOpen] = useState(false);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="font-semibold text-lg">Users</h1>
          <p className="text-muted-foreground text-xs">
            Manage roles and invite teammates. Invites are one-time links you
            share over Slack.
          </p>
        </div>
        <Button onClick={() => setInviteOpen(true)}>
          <UserPlusIcon />
          Invite user
        </Button>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Role</TableHead>
            <TableHead>Joined</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {mock.users.map((user) => (
            <TableRow key={user.id}>
              <TableCell className="font-medium">{user.name}</TableCell>
              <TableCell className="text-muted-foreground">
                {user.email}
              </TableCell>
              <TableCell>
                <div className="flex items-center gap-2">
                  <Select
                    onValueChange={(role) =>
                      mock.changeRole(user.id, role as Role)
                    }
                    value={user.role}
                  >
                    <SelectTrigger
                      aria-label={`Role for ${user.name}`}
                      className="w-24"
                      disabled={mock.isLastAdmin(user.id)}
                      size="sm"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent alignItemWithTrigger={false}>
                      <SelectItem value="admin">admin</SelectItem>
                      <SelectItem value="user">user</SelectItem>
                    </SelectContent>
                  </Select>
                  {mock.isLastAdmin(user.id) && (
                    <span className="text-[10px] text-muted-foreground">
                      Last admin
                    </span>
                  )}
                </div>
              </TableCell>
              <TableCell className="text-muted-foreground">
                {user.joinedAt}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      <div className="flex flex-col gap-2">
        <h2 className="font-semibold text-sm">Pending invites</h2>
        {mock.invites.length === 0 ? (
          <p className="text-muted-foreground text-xs">No pending invites.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Expiry</TableHead>
                <TableHead>Link</TableHead>
                <TableHead className="w-16" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {mock.invites.map((invite) => (
                <TableRow key={invite.id}>
                  <TableCell className="font-medium">{invite.email}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {invite.expiresAt}
                  </TableCell>
                  <TableCell>
                    <CopyInviteLinkButton url={invite.url} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      aria-label={`Revoke invite for ${invite.email}`}
                      onClick={() => mock.revokeInvite(invite.id)}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <XIcon />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      <InviteDialog
        createInvite={mock.createInvite}
        onOpenChange={setInviteOpen}
        open={inviteOpen}
      />
    </div>
  );
}

function CopyInviteLinkButton({ url }: { url: string }) {
  const { copied, copy } = useCopyToClipboard();

  return (
    <Button onClick={() => copy(url)} size="sm" variant="outline">
      {copied ? <CheckIcon /> : <CopyIcon />}
      {copied ? "Copied" : "Copy link"}
    </Button>
  );
}

function InviteDialog({
  open,
  onOpenChange,
  createInvite,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  createInvite: (email: string) => MockInvite;
}) {
  const [email, setEmail] = useState("");
  const [invite, setInvite] = useState<MockInvite | null>(null);
  const { copied, copy } = useCopyToClipboard();

  const handleOpenChange = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setEmail("");
      setInvite(null);
    }
  };

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Invite a user</DialogTitle>
          <DialogDescription>
            Generate a one-time link and share it over Slack. The invitee sets
            their own password. Links expire after 7 days.
          </DialogDescription>
        </DialogHeader>
        {invite ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor="invite-link-a">
              Invite link for {invite.email}
            </Label>
            <div className="flex items-center gap-2">
              <Input id="invite-link-a" readOnly value={invite.url} />
              <Button onClick={() => copy(invite.url)} variant="outline">
                {copied ? <CheckIcon /> : <CopyIcon />}
                {copied ? "Copied" : "Copy"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="invite-email-a">Email</Label>
            <Input
              id="invite-email-a"
              onChange={(event) => setEmail(event.target.value)}
              placeholder="teammate@dhis2.org"
              type="email"
              value={email}
            />
          </div>
        )}
        <DialogFooter>
          {invite ? (
            <Button onClick={() => handleOpenChange(false)} variant="outline">
              Done
            </Button>
          ) : (
            <Button
              disabled={!email.includes("@")}
              onClick={() => setInvite(createInvite(email))}
            >
              Generate link
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
