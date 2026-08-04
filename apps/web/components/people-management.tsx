"use client";

import {
  CaretDownIcon,
  CopySimpleIcon,
  UserPlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useForm } from "@tanstack/react-form";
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
import { Field, FieldError, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { useMutation, useQuery } from "convex/react";
import { type FormEvent, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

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

function formErrorMessage(error: unknown): string | undefined {
  if (typeof error === "string") {
    return error;
  }
}

function inviteExpiryLabel(expiresAt: number): string {
  const days = Math.ceil((expiresAt - Date.now()) / dayMs);
  if (days <= 0) {
    return "Expired · one-time use";
  }
  return `Expires in ${days} ${days === 1 ? "day" : "days"} · one-time use`;
}

async function copyText(value: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(value);
    toast.success(successMessage);
  } catch {
    toast.error("Couldn’t copy the link. Select and copy it manually.");
  }
}

function RoleControl({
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
}) {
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
}

function InviteDialog({
  link,
  onOpenChange,
}: {
  link: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog onOpenChange={onOpenChange} open={link !== null}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Invite link created</DialogTitle>
          <DialogDescription>
            Share this one-time link with your teammate. It expires after 7
            days.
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
}

export function PeopleManagement() {
  const members = useQuery(api.users.list);
  const invites = useQuery(api.invites.list);
  const createInvite = useMutation(api.invites.create);
  const revokeInvite = useMutation(api.invites.revoke);
  const setRole = useMutation(api.users.setRole);
  const [inviteLink, setInviteLink] = useState<string | null>(null);
  const [revokingInviteId, setRevokingInviteId] = useState<Id<"invites">>();
  const [changingMemberId, setChangingMemberId] = useState<string>();
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const adminCount =
    members?.filter((member) => member.role === "admin").length ?? 0;

  const inviteForm = useForm({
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
    validators: {
      onSubmit: inviteSchema,
    },
  });

  async function handleInviteSubmit(
    event: FormEvent<HTMLFormElement>
  ): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    try {
      await inviteForm.handleSubmit();
    } catch {
      // The submit handler has already stored the failure in the form error map.
    }
  }

  async function handleRevokeInvite(inviteId: Id<"invites">) {
    setRevokingInviteId(inviteId);
    try {
      await revokeInvite({ inviteId });
      toast.success("Invite revoked");
    } catch {
      toast.error("Couldn’t revoke the invite. Please try again.");
    } finally {
      setRevokingInviteId(undefined);
    }
  }

  async function handleRoleChange(memberId: string, role: MemberRole) {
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
  }

  return (
    <TooltipProvider>
      <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 py-4">
        <header>
          <h1 className="font-semibold text-xl">People</h1>
          <p className="mt-1 text-muted-foreground text-sm">
            Manage who has access and their roles.
          </p>
        </header>

        <section className="border p-4">
          <h2 className="font-medium text-sm">Invite a teammate</h2>
          <form className="mt-4" noValidate onSubmit={handleInviteSubmit}>
            <div className="flex items-start gap-2">
              <inviteForm.Field name="email">
                {(field) => {
                  const isInvalid = !field.state.meta.isValid;
                  return (
                    <Field className="flex-1" data-invalid={isInvalid}>
                      <FieldLabel className="sr-only" htmlFor={field.name}>
                        Email address
                      </FieldLabel>
                      <Input
                        aria-invalid={isInvalid}
                        autoComplete="email"
                        id={field.name}
                        name={field.name}
                        onBlur={field.handleBlur}
                        onChange={(event) =>
                          field.handleChange(event.target.value)
                        }
                        placeholder="name@example.com"
                        type="email"
                        value={field.state.value}
                      />
                      {isInvalid && (
                        <FieldError errors={field.state.meta.errors} />
                      )}
                    </Field>
                  );
                }}
              </inviteForm.Field>
              <inviteForm.Subscribe
                selector={(state) => [state.isFieldsValid, state.isSubmitting]}
              >
                {([isFieldsValid, isSubmitting]) => (
                  <Button
                    disabled={!isFieldsValid || isSubmitting}
                    type="submit"
                  >
                    <UserPlusIcon />
                    {isSubmitting ? "Creating…" : "Create invite link"}
                  </Button>
                )}
              </inviteForm.Subscribe>
            </div>
            <inviteForm.Subscribe
              selector={(state) => formErrorMessage(state.errorMap.onSubmit)}
            >
              {(submitError) =>
                submitError ? (
                  <FieldError className="mt-2">{submitError}</FieldError>
                ) : null
              }
            </inviteForm.Subscribe>
          </form>
          <p className="mt-3 text-muted-foreground text-xs/relaxed">
            Creates a one-time invite link. The invitee sets their own password.
            Links expire after 7 days.
          </p>
        </section>

        <section className="border">
          <div className="border-b px-4 py-3">
            <h2 className="font-medium text-sm">Pending invites</h2>
          </div>
          {invites === undefined ? (
            <p className="p-4 text-muted-foreground text-xs">Loading…</p>
          ) : invites.length === 0 ? (
            <p className="p-4 text-muted-foreground text-xs">
              No pending invites.
            </p>
          ) : (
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
                      onClick={() => void copyText(link, "Invite link copied")}
                      size="sm"
                      variant="ghost"
                    >
                      <CopySimpleIcon />
                      Copy link
                    </Button>
                    <Button
                      aria-label={`Revoke invite for ${invite.email}`}
                      disabled={revokingInviteId === invite.inviteId}
                      onClick={() => void handleRevokeInvite(invite.inviteId)}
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
            <h2 className="font-medium text-sm">Members</h2>
          </div>
          {members === undefined ? (
            <p className="p-4 text-muted-foreground text-xs">Loading…</p>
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
                      className="flex size-8 shrink-0 items-center justify-center bg-muted font-semibold text-xs"
                    >
                      {member.name.slice(0, 1).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm">{member.name}</p>
                      <p className="truncate text-muted-foreground text-xs">
                        {member.email} · Joined{" "}
                        {joinedDateFormatter.format(member.createdAt)}
                      </p>
                    </div>
                    <RoleControl
                      disabled={onlyAdmin}
                      memberId={member.id}
                      onChange={(memberId, role) =>
                        void handleRoleChange(memberId, role)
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
}
