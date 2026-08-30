"use client";

import { ArrowUpIcon, PlusIcon, XIcon } from "@phosphor-icons/react";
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
import {
  Queue,
  QueueItem,
  QueueItemAction,
  QueueItemActions,
  QueueItemContent,
  QueueItemIndicator,
  QueueList,
  QueueSection,
  QueueSectionContent,
  QueueSectionLabel,
  QueueSectionTrigger,
} from "@/components/ai-elements/queue";
import type { RunStatus } from "../fixture";

interface QueuedFollowUp {
  id: string;
  text: string;
}

const SEEDED_QUEUE: QueuedFollowUp[] = [
  {
    id: "queued-1",
    text: "Also export the corrected org units as a metadata JSON we can import on other instances.",
  },
];

export function FollowUpComposer({
  status,
  className,
}: {
  status: RunStatus;
  className?: string;
}) {
  const [text, setText] = useState("");
  const [queued, setQueued] = useState<QueuedFollowUp[]>(SEEDED_QUEUE);
  const idle = status === "idle";
  const running = status === "running";
  const canSubmit = (idle || running) && text.trim().length > 0;
  const placeholder = idle
    ? "Follow up…"
    : "Queue a follow-up — it runs when this turn finishes";

  return (
    <div className={cn("flex flex-col", className)}>
      {running && queued.length > 0 && (
        <Queue className="mx-auto max-h-[150px] w-[95%] overflow-y-auto rounded-b-none border-input border-b-0">
          <QueueSection>
            <QueueSectionTrigger>
              <QueueSectionLabel count={queued.length} label="queued" />
            </QueueSectionTrigger>
            <QueueSectionContent>
              <QueueList>
                {queued.map((message) => (
                  <QueueItem key={message.id}>
                    <div className="flex items-center gap-2">
                      <QueueItemIndicator />
                      <QueueItemContent>{message.text}</QueueItemContent>
                      <QueueItemActions>
                        <QueueItemAction
                          aria-label="Remove from queue"
                          onClick={() =>
                            setQueued((current) =>
                              current.filter(
                                (candidate) => candidate.id !== message.id
                              )
                            )
                          }
                        >
                          <XIcon size={12} />
                        </QueueItemAction>
                      </QueueItemActions>
                    </div>
                  </QueueItem>
                ))}
              </QueueList>
            </QueueSectionContent>
          </QueueSection>
        </Queue>
      )}
      <PromptInput
        className="bg-background"
        onSubmit={({ text: submitted }) => {
          if (!canSubmit) {
            return;
          }
          if (running) {
            setQueued((current) => [
              ...current,
              { id: crypto.randomUUID(), text: submitted },
            ]);
          } else {
            toast.success("Would send a follow-up turn", {
              description: `“${submitted.slice(0, 80)}${submitted.length > 80 ? "…" : ""}”`,
            });
          }
          setText("");
        }}
      >
        <PromptInputBody>
          <PromptInputAttachments>
            {(file) => <PromptInputAttachment data={file} />}
          </PromptInputAttachments>
          <PromptInputTextarea
            className="min-h-14 text-sm"
            onChange={(event) => setText(event.currentTarget.value)}
            placeholder={placeholder}
            value={text}
          />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools>
            <PromptInputActionMenu>
              <PromptInputActionMenuTrigger aria-label="Add attachments">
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
    </div>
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
