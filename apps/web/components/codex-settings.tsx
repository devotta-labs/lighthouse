"use client";

import { usePreloadedAuthQuery } from "@convex-dev/better-auth/nextjs/client";
import type { CodexLoginProgress } from "@workspace/backend/codex-sign-in";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import { Field, FieldLabel } from "@workspace/ui/components/field";
import { Input } from "@workspace/ui/components/input";
import { type Preloaded, useMutation } from "convex/react";
import { type FormEvent, useEffect, useState } from "react";
import { toast } from "sonner";
import {
  cancelCodexSignIn,
  pollCodexSignIn,
  startCodexSignIn,
} from "@/app/settings/codex-actions";

export function CodexSettings({
  preloadedCredentials,
  preloadedLogin,
}: {
  preloadedCredentials: Preloaded<typeof api.codexCredentials.list>;
  preloadedLogin: Preloaded<typeof api.codexCredentials.latestLogin>;
}) {
  const credentials = usePreloadedAuthQuery(preloadedCredentials) ?? [];
  const latestLogin = usePreloadedAuthQuery(preloadedLogin);
  const login = latestLogin?.status === "pending" ? latestLogin : null;
  const remove = useMutation(api.codexCredentials.remove);
  const [name, setName] = useState("");
  const [starting, setStarting] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [progress, setProgress] = useState<CodexLoginProgress>({
    status: "starting",
  });
  const [error, setError] = useState<string>();
  const loginId = login?.id;

  useEffect(() => {
    if (!loginId || starting) {
      return;
    }
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const next = await pollCodexSignIn(loginId);
        if (!active) {
          return;
        }
        setError(undefined);
        setProgress(next);
        if (next.status === "completed") {
          toast.success("ChatGPT connected");
          return;
        }
        if (
          next.status === "failed" ||
          next.status === "expired" ||
          next.status === "cancelled"
        ) {
          return;
        }
      } catch {
        if (active) {
          setError(
            "Could not check sign-in. Retrying; you can cancel and try again."
          );
        }
      }
      if (active) {
        timer = setTimeout(poll, 2500);
      }
    };
    setProgress({ status: "starting" });
    poll();
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [loginId, starting]);

  const start = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setStarting(true);
    setError(undefined);
    setProgress({ status: "starting" });
    try {
      await startCodexSignIn(name);
    } catch {
      setError(
        "Could not start sign-in. Check the server configuration or cancel an existing attempt and try again."
      );
    } finally {
      setStarting(false);
    }
  };

  return (
    <section
      aria-label="Codex connections"
      className="flex min-w-0 flex-col gap-6"
    >
      <div>
        <h2 className="font-medium">Codex</h2>
        <p className="mt-1 text-muted-foreground text-sm">
          Connect ChatGPT subscriptions for the team. Codex runs use an
          available connection from this shared pool.
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {credentials.map((credential) => (
          <li
            className="flex flex-wrap items-center justify-between gap-3 border p-4"
            key={credential.id}
          >
            <div className="min-w-0">
              <p className="truncate font-medium text-sm">{credential.name}</p>
              <p className="text-muted-foreground text-sm">
                {credential.email ?? "ChatGPT subscription"}
                {credential.planType ? ` · ${credential.planType}` : ""}
              </p>
              <p className="mt-1 text-muted-foreground text-xs">
                {credential.inUse ? "In use by a run" : "Available"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                disabled={credential.inUse || starting || Boolean(login)}
                onClick={() => setName(credential.name)}
                size="sm"
                variant="outline"
              >
                Reconnect
              </Button>
              <Button
                disabled={credential.inUse}
                onClick={async () => {
                  try {
                    await remove({ credentialId: credential.id });
                    toast.success("Connection removed from the pool");
                  } catch {
                    toast.error(
                      "Could not remove this connection. It may be in use."
                    );
                  }
                }}
                size="sm"
                variant="ghost"
              >
                Remove
              </Button>
            </div>
          </li>
        ))}
      </ul>
      {credentials.length === 0 && (
        <p className="text-muted-foreground text-sm">
          No ChatGPT subscriptions connected yet.
        </p>
      )}
      <form
        className="flex max-w-md flex-col gap-4 border p-4"
        onSubmit={start}
      >
        <Field>
          <FieldLabel htmlFor="codex-connection-name">
            Connection name
          </FieldLabel>
          <Input
            disabled={starting || Boolean(login)}
            id="codex-connection-name"
            maxLength={100}
            onChange={(event) => setName(event.target.value)}
            placeholder="Team Codex"
            required
            value={login?.name ?? name}
          />
        </Field>
        <p className="text-muted-foreground text-xs">
          Reuse a connection name to sign in again for that connection.
        </p>
        <Button
          disabled={starting || Boolean(login) || !name.trim()}
          type="submit"
        >
          {starting ? "Starting sign-in…" : "Sign in with ChatGPT"}
        </Button>
        {login && (
          <div className="flex flex-col gap-3" role="status">
            {progress.status === "awaitingSignIn" ? (
              <>
                <p className="text-sm">
                  Open ChatGPT and enter this one-time code:
                </p>
                <div className="flex items-center justify-between gap-2 rounded-md bg-muted p-3">
                  <code className="font-semibold tracking-wider">
                    {progress.userCode}
                  </code>
                  <Button
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(progress.userCode);
                        toast.success("Code copied");
                      } catch {
                        toast.error("Could not copy the code");
                      }
                    }}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    Copy
                  </Button>
                </div>
                <a
                  className="text-sm underline underline-offset-4"
                  href={progress.verificationUrl}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  Continue to ChatGPT
                </a>
                <p className="text-muted-foreground text-xs">
                  Enable device-code login in your ChatGPT security settings if
                  prompted. Keep this page open until connected.
                </p>
              </>
            ) : (
              <p className="text-muted-foreground text-sm">
                Waiting for ChatGPT sign-in…
              </p>
            )}
            <Button
              disabled={cancelling}
              onClick={async () => {
                setCancelling(true);
                try {
                  await cancelCodexSignIn(login.id);
                  setError(undefined);
                  setProgress({ status: "cancelled" });
                } catch {
                  setError("Could not cancel sign-in. Try again.");
                } finally {
                  setCancelling(false);
                }
              }}
              type="button"
              variant="outline"
            >
              Cancel sign-in
            </Button>
          </div>
        )}
        {(latestLogin?.status === "failed" ||
          progress.status === "failed" ||
          progress.status === "expired") && (
          <p className="text-destructive text-sm" role="alert">
            Sign-in did not complete. Enable device-code login in ChatGPT, then
            try again.
          </p>
        )}
        {error && (
          <p className="text-destructive text-sm" role="alert">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
