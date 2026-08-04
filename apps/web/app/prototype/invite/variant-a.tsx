"use client";

import {
  CheckCircleIcon,
  ClockIcon,
  LinkBreakIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import Image from "next/image";
import { useState } from "react";
import { type InviteState, MOCK_INVITE } from "./mock-invite";

export function VariantA({ state }: { state: InviteState }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/30 p-6">
      <div className="flex items-center gap-2.5 font-medium">
        <Image
          alt=""
          className="h-auto w-7"
          height={182}
          src="/dhis2-logo.svg"
          width={200}
        />
        DHIS2
      </div>
      <div className="w-full max-w-sm border bg-background p-6">
        {state === "valid" ? <AccountForm /> : <InvalidInvite state={state} />}
      </div>
    </main>
  );
}

function AccountForm() {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <CheckCircleIcon className="size-8 text-primary" weight="fill" />
        <h1 className="font-bold text-xl">Account created</h1>
        <p className="text-muted-foreground text-sm">
          You're all set. Welcome aboard.
        </p>
        <Button className="mt-2 w-full">Go to the board</Button>
      </div>
    );
  }

  return (
    <FieldGroup>
      <div className="flex flex-col gap-1 text-center">
        <h1 className="font-bold text-xl">Set up your account</h1>
        <p className="text-balance text-muted-foreground text-sm">
          You've been invited as{" "}
          <span className="font-medium text-foreground">
            {MOCK_INVITE.email}
          </span>
          .
        </p>
      </div>
      <Field>
        <FieldLabel htmlFor="invite-a-name">Name</FieldLabel>
        <Input
          id="invite-a-name"
          onChange={(event) => setName(event.target.value)}
          placeholder="Your full name"
          value={name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="invite-a-password">Password</FieldLabel>
        <Input
          id="invite-a-password"
          onChange={(event) => setPassword(event.target.value)}
          type="password"
          value={password}
        />
      </Field>
      <Field>
        <Button
          disabled={name.length === 0 || password.length < 8}
          onClick={() => setSubmitted(true)}
        >
          Create account
        </Button>
      </Field>
      <p className="text-center text-[11px] text-muted-foreground">
        This link works once and expires in {MOCK_INVITE.expiresIn}.
      </p>
    </FieldGroup>
  );
}

function InvalidInvite({ state }: { state: InviteState }) {
  return (
    <div className="flex flex-col items-center gap-3 py-4 text-center">
      {state === "expired" ? (
        <ClockIcon className="size-8 text-muted-foreground" />
      ) : (
        <LinkBreakIcon className="size-8 text-muted-foreground" />
      )}
      <h1 className="font-bold text-xl">
        {state === "expired"
          ? "This invite link has expired"
          : "This invite link was already used"}
      </h1>
      <p className="text-balance text-muted-foreground text-sm">
        {state === "expired"
          ? "Invite links are valid for 7 days. Ask an admin to send you a new one."
          : "Invite links only work once. If this wasn't you, ask an admin to send a new one."}
      </p>
    </div>
  );
}
