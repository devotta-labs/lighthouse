"use client";

import { useQueryClient } from "@tanstack/react-query";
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
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { startTriage } from "@/app/triage/actions";
import type { HarnessAvailability } from "@/components/harness-options";
import { HarnessPicker } from "@/components/harness-picker";

export interface RerunRequest {
  skipVerifier: boolean;
}

const OpenRerunDialog = ({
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
  request: RerunRequest;
}) => {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [harness, setHarness] = useState(defaultHarness);
  const [note, setNote] = useState("");
  const [skipVerifier, setSkipVerifier] = useState(request.skipVerifier);
  const [isPending, startTransition] = useTransition();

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

      await queryClient.invalidateQueries();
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
            aria-label="Skip the quality check"
            className="flex cursor-pointer items-start gap-2.5"
            htmlFor="rerun-skip-verifier"
          >
            <input
              checked={skipVerifier}
              className="accent-foreground mt-0.5 size-3.5"
              disabled={isPending}
              id="rerun-skip-verifier"
              onChange={(event) => setSkipVerifier(event.target.checked)}
              type="checkbox"
            />
            <span className="space-y-0.5">
              <span className="block text-sm font-medium">
                Skip the quality check
              </span>
              <span className="text-muted-foreground block text-xs leading-relaxed">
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
};

export const RerunDialog = (
  props: Omit<React.ComponentProps<typeof OpenRerunDialog>, "request"> & {
    request: RerunRequest | null;
  }
) => {
  if (!props.request) {
    return null;
  }

  return <OpenRerunDialog {...props} request={props.request} />;
};
