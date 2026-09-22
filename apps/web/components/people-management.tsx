"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import {
  CaretDownIcon,
  CopySimpleIcon,
  UserPlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { revalidateLogic } from "@tanstack/react-form";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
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
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import type { Preloaded } from "convex/react";
import { useMutation } from "convex/react";
import type { FormEvent } from "react";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

import { useAppForm } from "@/components/app-form";

const dayMs = 24 * 60 * 60 * 1000;

const joinedDateFormatter = new Intl.DateTimeFormat("en", {
  month: "long",
  year: "numeric",
});

type MemberRole = "admin" | "user";

const inviteSchema = z.object({
  email: z.email("Enter a valid email address."),
});

const defaultInviteValues: z.input<typeof inviteSchema> = { email: "" };

const inviteExpiryLabel = (expiresAt: number): string => {
  const days = Math.ceil((expiresAt - Date.now()) / dayMs);

  if (days <= 0) {
    return "Expired · one-time use";
  }

  return `Expires in ${days} ${days === 1 ? "day" : "days"} · one-time use`;
};

const copyText = async (value: string, successMessage: string) => {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(successMessage);
  } catch {
    toast.error("Couldn’t copy the link. Select and copy it manually.");
  }
};

const RoleControl = ({
  disabled,
  memberId,
  onChange,
  pending,
  role,
}: {
  disabled: boolean;
  memberId: string;
  onChange: (memberId: string, role: MemberRole) => void;
  pending: boolean;
  role: MemberRole;
}) => {
  if (disabled) {
    return (
      <Tooltip>
        <TooltipTrigger render={<span />}>
          <Button disabled size="sm" variant="outline">
            Admin
            <CaretDownIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>
          The only admin can’t be demoted. Promote someone else first.
        </TooltipContent>
      </Tooltip>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        disabled={pending}
        render={<Button size="sm" variant="outline" />}
      >
        {role === "admin" ? "Admin" : "User"}
        <CaretDownIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-32">
        <DropdownMenuRadioGroup
          onValueChange={(value) => {
            if (value === "admin" || value === "user") {
              onChange(memberId, value);
            }
          }}
          value={role}
        >
          <DropdownMenuRadioItem value="admin">Admin</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="user">User</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

const InviteDialog = ({
  link,
  onOpenChange,
}: {
  link: string | null;
  onOpenChange: (open: boolean) => void;
}) => (
  <Dialog onOpenChange={onOpenChange} open={link !== null}>
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Invite link created</DialogTitle>
        <DialogDescription>
          Share this one-time link with your teammate. It expires after 7 days.
        </DialogDescription>
      </DialogHeader>
      <div className="flex gap-2">
        <Input aria-label="Invite link" readOnly value={link ?? ""} />
        <Button
          aria-label="Copy invite link"
          onClick={() => {
            if (link) {
              void copyText(link, "Invite link copied");
            }
          }}
          size="icon"
          variant="outline"
        >
          <CopySimpleIcon />
        </Button>
      </div>
    </DialogContent>
  </Dialog>
);

const SKELETON_MEMBER_ROWS = ["first", "second", "third"];

export const PeopleManagementSkeleton = () => (
  <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-4">
    <header>
      <h1 className="text-xl font-semibold">People</h1>
      <p className="text-muted-foreground mt-1 text-sm">
        Manage who has access and their roles.
      </p>
    </header>

    <section className="border p-4">
      <h2 className="text-sm font-medium">Invite a teammate</h2>
      <div className="mt-4 flex items-start gap-2">
        <Skeleton className="h-9 flex-1" />
        <Skeleton className="h-9 w-40" />
      </div>
      <p className="text-muted-foreground mt-3 text-xs/relaxed">
        Creates a one-time invite link. The invitee sets their own password.
        Links expire after 7 days.
      </p>
    </section>

    <section className="border">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-medium">Pending invites</h2>
      </div>
      <p className="text-muted-foreground p-4 text-xs">Loading…</p>
    </section>

    <section className="border">
      <div className="border-b px-4 py-3">
        <h2 className="text-sm font-medium">Members</h2>
      </div>
      <div className="divide-y">
        {SKELETON_MEMBER_ROWS.map((row) => (
          <div className="flex items-center gap-3 px-4 py-3" key={row}>
            <Skeleton appearance="square" className="size-8 shrink-0" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <Skeleton className="h-4 w-32" />
              <Skeleton className="h-3 w-56" />
            </div>
            <Skeleton className="h-8 w-20" />
          </div>
        ))}
      </div>
    </section>
  </div>
);

export const PeopleManagement = ({
  preloadedPeople,
}: {
  preloadedPeople: Preloaded<typeof api.users.people>;
}) => {
  const people = usePreloadedAuthQuery(preloadedPeople);
  const members = people?.members;
  const invites = people?.invites;
  const createInvite = useMutation(api.invites.create);
  const revokeInvite = useMutation(api.invites.revoke);
  const setRole = useMutation(api.users.setRole);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<Id<"invites">>();
  const [changingMemberId, setChangingMemberId] = useState<string>();
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  const adminCount =
    members?.filter((member) => member.role === "admin").length ?? 0;

  const inviteForm = useAppForm({
    defaultValues: defaultInviteValues,
    onSubmit: async ({ formApi, value }) => {
      try {
        const token = await createInvite({
          email: value.email.trim().toLowerCase(),
        });

        setInviteLink(`${window.location.origin}/invite/${token}`);
        inviteForm.reset();
      } catch (error) {
        const submissionError =
          error instanceof Error
            ? error
            : new Error("Couldn’t create the invite link.");

        formApi.setErrorMap({
          onSubmit: { fields: {}, form: submissionError.message },
        });
        throw submissionError;
      }
    },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: inviteSchema },
  });

  const handleInviteSubmit = async (
    event: FormEvent<HTMLFormElement>
  ): Promise<void> => {
    event.preventDefault();
    event.stopPropagation();

    try {
      await inviteForm.handleSubmit();
    } catch {
      // The submit handler has already stored the failure in the form error map.
    }
  };

  const handleRevokeInvite = async (inviteId: Id<"invites">) => {
    setRevokingInviteId(inviteId);

    try {
      await revokeInvite({ inviteId });
      toast.success("Invite revoked");
    } catch {
      toast.error("Couldn’t revoke the invite. Please try again.");
    } finally {
      setRevokingInviteId(undefined);
    }
  };

  const handleRoleChange = async (memberId: string, role: MemberRole) => {
    setChangingMemberId(memberId);

    try {
      await setRole({ role, userId: memberId });
      toast.success("Role updated");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Couldn’t update the role."
      );
    } finally {
      setChangingMemberId(undefined);
    }
  };

  return (
    <TooltipProvider>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-4">
        <header>
          <h1 className="text-xl font-semibold">People</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Manage who has access and their roles.
          </p>
        </header>

        <section className="border p-4">
          <h2 className="text-sm font-medium">Invite a teammate</h2>
          <form className="mt-4" noValidate onSubmit={handleInviteSubmit}>
            <inviteForm.AppForm>
              <div className="flex items-start gap-2">
                <inviteForm.AppField name="email">
                  {(field) => (
                    <field.TextField
                      autoComplete="email"
                      grow
                      label="Email address"
                      hideLabel
                      placeholder="name@example.com"
                      type="email"
                    />
                  )}
                </inviteForm.AppField>
                <inviteForm.SubmitButton
                  label={
                    <>
                      <UserPlusIcon />
                      Create invite link
                    </>
                  }
                  submittingLabel={
                    <>
                      <UserPlusIcon />
                      Creating…
                    </>
                  }
                />
              </div>
              <inviteForm.SubmitError className="mt-2" />
            </inviteForm.AppForm>
          </form>
          <p className="text-muted-foreground mt-3 text-xs/relaxed">
            Creates a one-time invite link. The invitee sets their own password.
            Links expire after 7 days.
          </p>
        </section>

        <section className="border">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-medium">Pending invites</h2>
          </div>
          {Boolean(invites === undefined) && (
            <p className="text-muted-foreground p-4 text-xs">Loading…</p>
          )}
          {!(invites === undefined) && Boolean(invites.length === 0) && (
            <p className="text-muted-foreground p-4 text-xs">
              No pending invites.
            </p>
          )}
          {!(invites === undefined) && !(invites.length === 0) && (
            <div className="divide-y">
              {invites.map((invite) => {
                const link = `${origin}/invite/${invite.token}`;

                return (
                  <div
                    className="flex items-center gap-3 px-4 py-3"
                    key={invite.inviteId}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{invite.email}</p>
                      <p className="text-muted-foreground text-xs">
                        {inviteExpiryLabel(invite.expiresAt)}
                      </p>
                    </div>
                    <Button
                      onClick={async () => {
                        await copyText(link, "Invite link copied");
                      }}
                      size="sm"
                      variant="ghost"
                    >
                      <CopySimpleIcon />
                      Copy link
                    </Button>
                    <Button
                      aria-label={`Revoke invite for ${invite.email}`}
                      disabled={revokingInviteId === invite.inviteId}
                      onClick={async () => {
                        await handleRevokeInvite(invite.inviteId);
                      }}
                      size="icon-sm"
                      variant="ghost"
                    >
                      <XIcon />
                    </Button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="border">
          <div className="border-b px-4 py-3">
            <h2 className="text-sm font-medium">Members</h2>
          </div>
          {members === undefined ? (
            <p className="text-muted-foreground p-4 text-xs">Loading…</p>
          ) : (
            <div className="divide-y">
              {members.map((member) => {
                const onlyAdmin = member.role === "admin" && adminCount === 1;

                return (
                  <div
                    className="flex items-center gap-3 px-4 py-3"
                    key={member.id}
                  >
                    <div
                      aria-hidden="true"
                      className="bg-muted flex size-8 shrink-0 items-center justify-center text-xs font-semibold"
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{member.name}</p>
                      <p className="text-muted-foreground truncate text-xs">
                        {member.email} · Joined{" "}
                        {joinedDateFormatter.format(member.createdAt)}
                      </p>
                    </div>
                    <RoleControl
                      disabled={onlyAdmin}
                      memberId={member.id}
                      onChange={(memberId, role) =>
                        handleRoleChange(memberId, role)
                      }
                      pending={changingMemberId === member.id}
                      role={member.role}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>
      <InviteDialog
        link={inviteLink}
        onOpenChange={(open) => {
          if (!open) {
            setInviteLink(null);
          }
        }}
      />
    </TooltipProvider>
  );
};
