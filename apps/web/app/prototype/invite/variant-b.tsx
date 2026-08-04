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

export function VariantB({ state }: { state: InviteState }) {
  return (
    <main className="grid min-h-svh lg:grid-cols-2">
      <div className="flex flex-col gap-4 p-6 md:p-10">
        <div className="flex justify-center md:justify-start">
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
        </div>
        <div className="flex flex-1 items-center justify-center">
          <div className="w-full max-w-xs">
            {state === "valid" ? (
              <AccountForm />
            ) : (
              <InvalidInvite state={state} />
            )}
          </div>
        </div>
      </div>
      <div className="relative hidden overflow-hidden bg-primary lg:block">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_25%_20%,color-mix(in_oklab,var(--color-primary-foreground)_18%,transparent),transparent_42%),linear-gradient(145deg,color-mix(in_oklab,var(--color-primary)_82%,black),var(--color-primary))]" />
        <div className="relative flex h-full flex-col justify-end p-12 text-primary-foreground">
          <p className="max-w-md text-balance font-semibold text-3xl tracking-tight">
            You've been invited to join the team.
          </p>
          <p className="mt-3 max-w-md text-primary-foreground/70 text-sm">
            Investigate, reproduce, and resolve issues together in one place.
          </p>
        </div>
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
      <div className="flex flex-col items-center gap-3 text-center">
        <CheckCircleIcon className="size-8 text-primary" weight="fill" />
        <h1 className="font-bold text-2xl">Account created</h1>
        <p className="text-muted-foreground text-sm">You're all set.</p>
        <Button className="mt-2 w-full">Continue</Button>
      </div>
    );
  }

  return (
    <FieldGroup>
      <div className="flex flex-col items-center gap-1 text-center">
        <h1 className="font-bold text-2xl">Create your account</h1>
        <p className="text-balance text-muted-foreground text-sm">
          You've been invited as{" "}
          <span className="font-medium text-foreground">
            {MOCK_INVITE.email}
          </span>
          .
        </p>
      </div>
      <Field>
        <FieldLabel htmlFor="invite-b-name">Name</FieldLabel>
        <Input
          id="invite-b-name"
          onChange={(event) => setName(event.target.value)}
          placeholder="Your full name"
          value={name}
        />
      </Field>
      <Field>
        <FieldLabel htmlFor="invite-b-password">Password</FieldLabel>
        <Input
          id="invite-b-password"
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
      <p className="text-center text-[10px] text-muted-foreground">
        Expires in {MOCK_INVITE.expiresIn}
      </p>
    </FieldGroup>
  );
}

function InvalidInvite({ state }: { state: InviteState }) {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      {state === "expired" ? (
        <ClockIcon className="size-8 text-muted-foreground" />
      ) : (
        <LinkBreakIcon className="size-8 text-muted-foreground" />
      )}
      <h1 className="font-bold text-2xl">
        {state === "expired" ? "Link expired" : "Link already used"}
      </h1>
      <p className="text-balance text-muted-foreground text-sm">
        {state === "expired"
          ? "Invite links are valid for 7 days. Ask an admin to send you a new one."
          : "Invite links only work once. If this wasn't you, ask an admin to send a new one."}
      </p>
    </div>
  );
}
