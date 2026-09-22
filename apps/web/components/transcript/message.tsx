"use client";

import { CaretRightIcon, CheckIcon, CopyIcon } from "@phosphor-icons/react";
import type { TriageUIMessage } from "@workspace/triage-agent";
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble";
import { Message, MessageContent } from "@workspace/ui/components/message";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, MotionConfig, m } from "motion/react";
import { memo, useEffect, useMemo, useRef, useState } from "react";

import { ActivityGroup } from "./activity";
import { LAYOUT_TRANSITION } from "./animation";
import { segmentParts } from "./parts";

const COPY_CONFIRMATION_MS = 1500;

export const UserPrompt = ({ text }: { text: string }) => {
  const [expanded, setExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const resetCopiedTimeout = useRef<ReturnType<typeof setTimeout>>(undefined);
  const clampable = text.length > 400;

  useEffect(
    () => () => {
      clearTimeout(resetCopiedTimeout.current);
    },
    []
  );

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      clearTimeout(resetCopiedTimeout.current);
      resetCopiedTimeout.current = setTimeout(
        () => setCopied(false),
        COPY_CONFIRMATION_MS
      );
    } catch {
      setCopied(false);
    }
  };

  return (
    <Message align="end">
      <MessageContent>
        <div className="flex w-full flex-col items-end gap-1">
          <Bubble align="end" className="max-w-[85%]" variant="muted">
            <BubbleContent appearance="message">
              <p
                className={cn(
                  "text-sm leading-relaxed break-words whitespace-pre-wrap",
                  clampable && !expanded && "line-clamp-6"
                )}
              >
                {text}
              </p>
              {clampable && (
                <button
                  className="text-muted-foreground hover:text-foreground mt-1.5 text-xs font-medium transition-colors"
                  onClick={() => setExpanded((value) => !value)}
                  type="button"
                >
                  {expanded ? "Show less" : "Show more"}
                </button>
              )}
            </BubbleContent>
          </Bubble>
          <button
            aria-label={copied ? "Copied message" : "Copy message"}
            className="text-muted-foreground/60 hover:bg-muted hover:text-foreground mr-2 flex size-5 items-center justify-center rounded-sm transition-colors"
            onClick={copyPrompt}
            type="button"
          >
            {copied ? (
              <CheckIcon className="size-3" weight="bold" />
            ) : (
              <CopyIcon className="size-3" />
            )}
          </button>
        </div>
      </MessageContent>
    </Message>
  );
};

const TranscriptMessageView = ({
  message,
  streaming,
}: {
  message: TriageUIMessage;
  streaming: boolean;
}) => {
  const segments = useMemo(
    () =>
      message.role === "user" ? [] : segmentParts(message.id, message.parts),
    [message.id, message.parts, message.role]
  );

  if (message.role === "user") {
    const text = message.parts
      .flatMap((part) => (part.type === "text" ? [part.text] : []))
      .join("\n\n");

    return text.trim().length > 0 ? <UserPrompt text={text} /> : null;
  }

  if (segments.length === 0) {
    return null;
  }

  return (
    <MotionConfig reducedMotion="user">
      <m.div className="flex flex-col gap-4" layout="position">
        <AnimatePresence initial={false}>
          {segments.map((segment, index) => (
            <m.div
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              initial={{ opacity: 0, y: -4 }}
              key={segment.key}
              layout="position"
              transition={LAYOUT_TRANSITION}
            >
              {segment.kind === "text" ? (
                <Response
                  isAnimating={streaming && index === segments.length - 1}
                >
                  {segment.text}
                </Response>
              ) : (
                <ActivityGroup items={segment.items} />
              )}
            </m.div>
          ))}
        </AnimatePresence>
      </m.div>
    </MotionConfig>
  );
};

export const TranscriptMessage = memo(TranscriptMessageView);

export const WorkedForHeader = ({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) => (
  <button
    className="text-muted-foreground hover:text-foreground flex w-fit items-center gap-1.5 text-xs transition-colors"
    onClick={onToggle}
    type="button"
  >
    <span>{label}</span>
    <CaretRightIcon
      className={cn(
        "size-3 shrink-0 transition-transform",
        open && "rotate-90"
      )}
    />
  </button>
);
