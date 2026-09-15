"use client";

import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Label } from "@workspace/ui/components/label";
import { Textarea } from "@workspace/ui/components/textarea";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { toast } from "sonner";

import { startTriage } from "@/app/triage/actions";
import {
  type HarnessAvailability,
  HarnessPicker,
} from "@/components/harness-picker";

export interface RerunRequest {
  skipVerifier: boolean;
}

export function RerunDialog({
  defaultHarness,
  harnessAvailability,
  jiraKey,
  onClose,
  request,
}: {
  defaultHarness: ExecutionHarnessProvider;
  harnessAvailability: HarnessAvailability;
  jiraKey: string;
  onClose: () => void;
  request: RerunRequest | null;
}) {
  const router = useRouter();
  const [harness, setHarness] = useState(defaultHarness);
  const [note, setNote] = useState("");
  const [skipVerifier, setSkipVerifier] = useState(false);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    if (request) {
      setHarness(defaultHarness);
      setNote("");
      setSkipVerifier(request.skipVerifier);
    }
  }, [request, defaultHarness]);

  const start = () => {
    const trimmedNote = note.trim();
    startTransition(async () => {
      const result = await startTriage(jiraKey, harness, {
        rerunNote: trimmedNote.length > 0 ? trimmedNote : undefined,
        skipVerifier,
      });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      onClose();
      router.push(`/triage/${jiraKey}/runs/${result.runId}`);
    });
  };

  return (
    <Dialog onOpenChange={(open) => !open && onClose()} open={request !== null}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rerun triage</DialogTitle>
          <DialogDescription>
            Starts a completely new run for this ticket.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label>Harness</Label>
            <HarnessPicker
              disabled={isPending}
              harnessAvailability={harnessAvailability}
              onChange={setHarness}
              value={harness}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="rerun-note">Why are you rerunning?</Label>
            <Textarea
              disabled={isPending}
              id="rerun-note"
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Reporter added reproduction steps in the Jira comments"
              rows={3}
              value={note}
            />
            <p className="text-muted-foreground text-xs">
              Optional. The note is given to the agents and shown on the new run
              dashboard.
            </p>
          </div>
          <label
            className="flex cursor-pointer items-start gap-2.5"
            htmlFor="rerun-skip-verifier"
          >
            <input
              checked={skipVerifier}
              className="mt-0.5 size-3.5 accent-foreground"
              disabled={isPending}
              id="rerun-skip-verifier"
              onChange={(event) => setSkipVerifier(event.target.checked)}
              type="checkbox"
            />
            <span className="space-y-0.5">
              <span className="block font-medium text-sm">
                Skip the quality check
              </span>
              <span className="block text-muted-foreground text-xs leading-relaxed">
                Go straight to reproduction. The new run will not have a
                verifier verdict.
              </span>
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button disabled={isPending} onClick={onClose} variant="outline">
            Cancel
          </Button>
          <Button
            disabled={isPending || !harnessAvailability[harness]}
            onClick={start}
          >
            {isPending ? "Starting…" : "Start run"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
