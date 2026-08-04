"use client";

import {
  CheckCircleIcon,
  ClockIcon,
  EnvelopeSimpleOpenIcon,
  LinkBreakIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import { Field, FieldGroup, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { Separator } from "@workspace/ui/components/separator";
import Image from "next/image";
import { useState } from "react";
import { type InviteState, MOCK_INVITE } from "./mock-invite";

export function VariantC({ state }: { state: InviteState }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 p-6">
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
      <div className="w-full max-w-md border">
        {state === "valid" ? <InviteFlow /> : <InvalidInvite state={state} />}
      </div>
    </main>
  );
}

function InviteFlow() {
  const [accepted, setAccepted] = useState(false);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [submitted, setSubmitted] = useState(false);

  if (submitted) {
    return (
      <div className="flex flex-col items-center gap-3 p-6 text-center">
        <CheckCircleIcon className="size-8 text-primary" weight="fill" />
        <h1 className="font-bold text-xl">Account created</h1>
        <p className="text-muted-foreground text-sm">
          You're all set. Welcome aboard.
        </p>
        <Button className="mt-2">Go to the board</Button>
      </div>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="flex flex-col items-center gap-3 p-6 text-center">
        <EnvelopeSimpleOpenIcon className="size-8 text-primary" />
        <h1 className="font-bold text-xl">You've been invited</h1>
        <p className="text-balance text-muted-foreground text-sm">
          <span className="font-medium text-foreground">
            {MOCK_INVITE.invitedBy}
          </span>{" "}
          invited{" "}
          <span className="font-medium text-foreground">
            {MOCK_INVITE.email}
          </span>{" "}
          to collaborate on DHIS2 issue triage.
        </p>
        <p className="text-[11px] text-muted-foreground">
          One-time link · expires in {MOCK_INVITE.expiresIn}
        </p>
        {!accepted && (
          <Button className="mt-2" onClick={() => setAccepted(true)}>
            Accept invitation
          </Button>
        )}
      </div>
      {accepted && (
        <>
          <Separator />
          <div className="bg-muted/30 p-6">
            <FieldGroup>
              <Field>
                <FieldLabel htmlFor="invite-c-name">Name</FieldLabel>
                <Input
                  id="invite-c-name"
                  onChange={(event) => setName(event.target.value)}
                  placeholder="Your full name"
                  value={name}
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="invite-c-password">
                  Choose a password
                </FieldLabel>
                <Input
                  id="invite-c-password"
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
            </FieldGroup>
          </div>
        </>
      )}
    </div>
  );
}

function InvalidInvite({ state }: { state: InviteState }) {
  return (
    <div className="flex flex-col items-center gap-3 p-6 text-center">
      {state === "expired" ? (
        <ClockIcon className="size-8 text-muted-foreground" />
      ) : (
        <LinkBreakIcon className="size-8 text-muted-foreground" />
      )}
      <h1 className="font-bold text-xl">
        {state === "expired"
          ? "This invitation has expired"
          : "This invitation was already used"}
      </h1>
      <p className="text-balance text-muted-foreground text-sm">
        {state === "expired"
          ? "Invite links are valid for 7 days. Ask an admin to send you a new one."
          : "Invite links only work once. If this wasn't you, ask an admin to send a new one."}
      </p>
    </div>
  );
}
