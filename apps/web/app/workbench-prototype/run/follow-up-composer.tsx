"use client";

import { ArrowUpIcon, PlusIcon } from "@phosphor-icons/react";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputAttachment,
  PromptInputAttachments,
  PromptInputBody,
  PromptInputFooter,
  PromptInputTextarea,
  PromptInputTools,
} from "@workspace/ui/components/ai-elements/prompt-input";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import { toast } from "sonner";
import type { RunStatus } from "../fixture";

export function FollowUpComposer({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  const [text, setText] = useState("");
  const idle = status === "idle";
  const canSubmit = idle && text.trim().length > 0;
  const placeholder = idle
    ? "Follow up…"
    : "The agent is working — follow up when the run is idle";

  return (
    <PromptInput
      className={cn("bg-background", !idle && "opacity-60", className)}
      onSubmit={({ text: submitted }) => {
        if (!canSubmit) {
          return;
        }
        toast.success("Would send a follow-up turn", {
          description: `“${submitted.slice(0, 80)}${submitted.length > 80 ? "…" : ""}”`,
        });
        setText("");
      }}
    >
      <PromptInputBody>
        <PromptInputAttachments>
          {(file) => <PromptInputAttachment data={file} />}
        </PromptInputAttachments>
        <PromptInputTextarea
          className="min-h-14 text-sm"
          disabled={!idle}
          onChange={(event) => setText(event.currentTarget.value)}
          placeholder={placeholder}
          value={text}
        />
      </PromptInputBody>
      <PromptInputFooter>
        <PromptInputTools>
          <PromptInputActionMenu>
            <PromptInputActionMenuTrigger
              aria-label="Add attachments"
              disabled={!idle}
            >
              <PlusIcon className="size-4" weight="bold" />
            </PromptInputActionMenuTrigger>
            <PromptInputActionMenuContent>
              <PromptInputActionAddAttachments label="Attach files" />
            </PromptInputActionMenuContent>
          </PromptInputActionMenu>
        </PromptInputTools>
        <PromptInputTools>
          <PromptInputSubmitButton canSubmit={canSubmit} />
        </PromptInputTools>
      </PromptInputFooter>
    </PromptInput>
  );
}

function PromptInputSubmitButton({ canSubmit }: { canSubmit: boolean }) {
  return (
    <button
      aria-disabled={!canSubmit}
      aria-label="Send follow-up"
      className={cn(
        "flex size-7 items-center justify-center rounded-md bg-foreground text-background transition-opacity",
        !canSubmit && "pointer-events-none opacity-40"
      )}
      type="submit"
    >
      <ArrowUpIcon className="size-4" weight="bold" />
    </button>
  );
}
