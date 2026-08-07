"use client";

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
import { useEffect, useState } from "react";
import { toast } from "sonner";

export interface RerunRequest {
  skipVerifier: boolean;
}

export function useRerunDialog() {
  const [request, setRequest] = useState<RerunRequest | null>(null);
  return {
    close: () => setRequest(null),
    open: (skipVerifier: boolean) => setRequest({ skipVerifier }),
    request,
  };
}

export function RerunDialog({
  request,
  onClose,
  runNumber,
}: {
  request: RerunRequest | null;
  onClose: () => void;
  runNumber: number;
}) {
  const [note, setNote] = useState("");
  const [skipVerifier, setSkipVerifier] = useState(false);
  const open = request !== null;

  useEffect(() => {
    if (request) {
      setNote("");
      setSkipVerifier(request.skipVerifier);
    }
  }, [request]);

  const start = () => {
    toast.success(
      `Would start run #${runNumber + 1}${skipVerifier ? " without the quality check" : ""}`
    );
    onClose();
  };

  return (
    <Dialog onOpenChange={(value) => !value && onClose()} open={open}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Rerun triage</DialogTitle>
          <DialogDescription>
            Starts a completely new run for this ticket.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="rerun-note">Why are you rerunning?</Label>
            <Textarea
              id="rerun-note"
              onChange={(event) => setNote(event.target.value)}
              placeholder="e.g. Reporter added reproduction steps in the Jira comments"
              rows={3}
              value={note}
            />
            <p className="text-muted-foreground text-xs">
              Required. The note is given to the agents and shown on the new
              run's dashboard.
            </p>
          </div>
          <label
            className="flex cursor-pointer items-start gap-2.5"
            htmlFor="rerun-skip-verifier"
          >
            <input
              checked={skipVerifier}
              className="mt-0.5 size-3.5 accent-foreground"
              id="rerun-skip-verifier"
              onChange={(event) => setSkipVerifier(event.target.checked)}
              type="checkbox"
            />
            <span className="space-y-0.5">
              <span className="block font-medium text-sm">
                Skip the quality check
              </span>
              <span className="block text-muted-foreground text-xs leading-relaxed">
                Goes straight to reproduction. This run won't get a verifier
                verdict.
              </span>
            </span>
          </label>
        </div>
        <DialogFooter>
          <Button onClick={onClose} variant="outline">
            Cancel
          </Button>
          <Button disabled={note.trim().length === 0} onClick={start}>
            Start run
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
