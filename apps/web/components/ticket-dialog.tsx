"use client";

import { convexAction } from "@convex-dev/react-query";
import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  PaperclipIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Doc, Id } from "@workspace/backend/convex/_generated/dataModel";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Button } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select";
import { cn } from "@workspace/ui/lib/utils";
import DOMPurify from "dompurify";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import Link from "next/link";
import { useId, useLayoutEffect, useRef, useState, useTransition } from "react";

import { startTriage } from "@/app/triage/actions";
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog";
import { HarnessIcon } from "@/components/harness-icon";
import { TICKET_STATUS_LABELS } from "@/lib/triage/status";

const COLLAPSED_DESCRIPTION_HEIGHT = 300;

const richText = cn(
  "break-words text-sm leading-relaxed",
  "[&_a:hover]:text-foreground [&_a]:underline [&_a]:underline-offset-2",
  "[&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_h1]:mt-4 [&_h1]:font-semibold [&_h1]:text-sm [&_h2]:mt-4 [&_h2]:font-semibold [&_h2]:text-sm [&_h3]:mt-3 [&_h3]:font-medium [&_h3]:text-sm",
  "[&_.panel]:border-none [&_code]:font-mono [&_code]:text-xs [&_pre]:mt-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:bg-muted/50 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs",
  "[&_.jira-issue-macro]:inline-flex [&_.jira-issue-macro]:items-center [&_.jira-issue-macro]:gap-1.5 [&_.jira-issue-macro]:rounded-md [&_.jira-issue-macro]:bg-muted [&_.jira-issue-macro]:px-1.5 [&_.jira-issue-macro]:py-0.5 [&_.jira-issue-macro]:align-middle [&_.jira-issue-macro]:text-xs",
  "[&_a.jira-issue-macro-key:hover]:underline [&_a.jira-issue-macro-key]:font-medium [&_a.jira-issue-macro-key]:no-underline",
  "[&_.aui-lozenge]:text-muted-foreground",
  "[&_img.icon]:inline [&_img.icon]:align-text-bottom [&_img:not(.icon)]:my-2 [&_img:not(.icon)]:rounded-md [&_img:not(.icon)]:border [&_img]:max-w-full",
  "[&_blockquote]:mt-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_table]:mt-2 [&_table]:border-collapse [&_td]:border [&_td]:p-1.5 [&_th]:border [&_th]:p-1.5"
);

const sanitize = (html: string) =>
  DOMPurify.sanitize(html, { ADD_ATTR: ["target"] });

const formatDate = (value: number) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

const formatSize = (bytes: number) =>
  bytes >= 1_048_576
    ? `${(bytes / 1_048_576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`;

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-muted-foreground text-xs">{label}</div>
      <div className="mt-0.5 text-sm">{value}</div>
    </div>
  );
}

function TicketDescriptionSkeleton() {
  return (
    <section className="mt-6">
      <h3 className="font-medium text-muted-foreground text-xs">Description</h3>
      <div className="mt-3.5 space-y-3">
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-11/12 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-3/5 animate-pulse rounded bg-muted" />
      </div>
    </section>
  );
}

function TicketDescription({
  html,
  attachments,
}: {
  html: string;
  attachments: Array<{
    fileName: string;
    mimeType: string;
    size: number;
    url: string;
  }>;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isTruncated, setIsTruncated] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const isExpandable = isTruncated || attachments.length > 0;

  // biome-ignore lint/correctness/useExhaustiveDependencies: Re-run truncation measurement when description HTML changes.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!content) {
      return;
    }

    const updateTruncation = () => {
      setIsTruncated(content.scrollHeight > COLLAPSED_DESCRIPTION_HEIGHT + 1);
    };

    setIsExpanded(false);
    updateTruncation();
    const observer = new ResizeObserver(updateTruncation);
    observer.observe(content);
    return () => observer.disconnect();
  }, [html]);

  return (
    <MotionConfig reducedMotion="user">
      <section className="mt-6">
        <h3 className="font-medium text-muted-foreground text-xs">
          Description
        </h3>
        <motion.div
          animate={{
            height:
              isTruncated && !isExpanded
                ? COLLAPSED_DESCRIPTION_HEIGHT
                : "auto",
          }}
          className="relative mt-3 overflow-hidden"
          initial={false}
          transition={{
            duration: hasInteracted ? 0.4 : 0,
            ease: [0.32, 0.72, 0, 1],
          }}
        >
          <div ref={contentRef}>
            {html ? (
              <div
                className={cn(richText, "[&>*:first-child]:mt-0")}
                dangerouslySetInnerHTML={{ __html: sanitize(html) }}
              />
            ) : (
              <p className="text-muted-foreground text-sm">No description.</p>
            )}
          </div>
          <AnimatePresence>
            {!isExpanded && isTruncated && (
              <motion.div
                animate={{ opacity: 1 }}
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-background via-background/70 to-background/0"
                exit={{ opacity: 0 }}
                initial={{ opacity: 0 }}
                transition={{ duration: hasInteracted ? 0.25 : 0 }}
              />
            )}
          </AnimatePresence>
        </motion.div>
        <AnimatePresence initial={false}>
          {isExpanded && attachments.length > 0 && (
            <motion.div
              animate={{ height: "auto", marginTop: 20, opacity: 1 }}
              className="overflow-hidden"
              exit={{ height: 0, marginTop: 0, opacity: 0 }}
              initial={{ height: 0, marginTop: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
            >
              <h4 className="font-medium text-muted-foreground text-xs">
                Attachments
              </h4>
              <ul className="mt-2 space-y-1">
                {attachments.map((attachment) => (
                  <li key={attachment.url}>
                    <a
                      className="inline-flex items-center gap-1.5 text-sm hover:underline"
                      href={
                        attachment.mimeType.startsWith("image/")
                          ? `/attachment?url=${encodeURIComponent(attachment.url)}&name=${encodeURIComponent(attachment.fileName)}`
                          : attachment.url
                      }
                      rel="noopener noreferrer"
                      target="_blank"
                    >
                      <PaperclipIcon className="size-3.5 text-muted-foreground" />
                      {attachment.fileName}
                      <span className="text-muted-foreground text-xs">
                        {formatSize(attachment.size)}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>
        {isExpandable && (
          <button
            aria-expanded={isExpanded}
            className={cn(
              "mt-1.5 -ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-muted-foreground text-xs transition-colors",
              "hover:bg-muted/60 hover:text-foreground"
            )}
            onClick={() => {
              setHasInteracted(true);
              setIsExpanded((expanded) => !expanded);
            }}
            type="button"
          >
            <motion.span
              animate={{ rotate: isExpanded ? 180 : 0 }}
              className="flex"
              initial={false}
              transition={{ duration: 0.25 }}
            >
              <CaretDownIcon className="size-3" />
            </motion.span>
            {isExpanded ? "Show less" : "Show more"}
          </button>
        )}
      </section>
    </MotionConfig>
  );
}

function OpenTicketActions({
  ticket,
  isCodexConfigured,
  onStarted,
}: {
  ticket: Doc<"tickets">;
  isCodexConfigured: boolean;
  onStarted: () => void;
}) {
  const [isStarting, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const codexAvailabilityDescriptionId = useId();

  const handleStart = (harness: ExecutionHarnessProvider) => {
    setError(null);
    startTransition(async () => {
      const result = await startTriage(ticket.jiraKey, harness);
      if (result.ok) {
        onStarted();
      } else {
        setError(result.error);
      }
    });
  };

  return (
    <div>
      <h2 className="font-medium text-muted-foreground text-xs">Actions</h2>
      <Select
        onValueChange={(harness) => {
          if (harness === "claude-code" || harness === "codex") {
            handleStart(harness);
          }
        }}
        value={null}
      >
        <SelectTrigger
          aria-describedby={
            isCodexConfigured ? undefined : codexAvailabilityDescriptionId
          }
          aria-label="Start triage with"
          className="mt-2 w-full border-transparent bg-primary text-primary-foreground hover:bg-primary/80 [&>svg:last-child]:text-primary-foreground/70"
          disabled={isStarting}
        >
          <SelectValue
            className="data-placeholder:text-primary-foreground!"
            placeholder={isStarting ? "Starting…" : "Start triage"}
          />
        </SelectTrigger>
        <SelectContent align="start" alignItemWithTrigger={false}>
          <SelectItem value="claude-code">
            <HarnessIcon provider="claude-code" />
            Claude
          </SelectItem>
          <SelectItem disabled={!isCodexConfigured} value="codex">
            <HarnessIcon provider="codex" />
            Codex
          </SelectItem>
        </SelectContent>
      </Select>
      {!isCodexConfigured && (
        <span className="sr-only" id={codexAvailabilityDescriptionId}>
          Codex is unavailable because no credentials are configured.
        </span>
      )}
      {error && <p className="mt-2 text-red-500 text-sm">{error}</p>}
    </div>
  );
}

function TicketRunActions({
  runId,
  onCancelled,
}: {
  runId: Id<"triageRuns">;
  onCancelled: () => void;
}) {
  const [isConfirming, setIsConfirming] = useState(false);
  const cancel = useCancelTriage(runId, () => {
    setIsConfirming(false);
    onCancelled();
  });

  return (
    <div>
      <h2 className="font-medium text-muted-foreground text-xs">Actions</h2>
      <div className="mt-2 flex w-full">
        <Button
          className="min-w-0 flex-1 justify-start rounded-r-none"
          nativeButton={false}
          render={<Link href={`/triage/runs/${runId}`} />}
          variant="secondary"
        >
          View
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Run actions"
            disabled={cancel.isPending}
            render={
              <Button
                className="-ml-px rounded-l-none border-l border-l-secondary-foreground/15"
                size="icon"
                variant="secondary"
              />
            }
          >
            <CaretDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              onClick={() => setIsConfirming(true)}
              variant="destructive"
            >
              Cancel
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CancelRunDialog
        isPending={cancel.isPending}
        onConfirm={cancel.requestCancel}
        onOpenChange={setIsConfirming}
        open={isConfirming}
      />
    </div>
  );
}

export function TicketDialog({
  isCodexConfigured,
  ticket,
  onOpenChange,
}: {
  isCodexConfigured: boolean;
  ticket: Doc<"tickets"> | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: details, isPending } = useQuery({
    ...convexAction(api.jira.issueDetails, {
      jiraKey: ticket?.jiraKey ?? "",
    }),
    enabled: ticket !== null,
  });

  return (
    <Dialog onOpenChange={onOpenChange} open={ticket !== null}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        {ticket && (
          <div className="flex min-h-80 w-full min-w-0 flex-1 flex-col overflow-hidden sm:flex-row">
            <article className="min-w-0 flex-1 overflow-y-auto p-6">
              <div className="font-mono text-muted-foreground text-xs">
                {ticket.jiraKey}
              </div>
              <DialogTitle className="mt-2 font-semibold text-base leading-snug">
                {ticket.summary}
              </DialogTitle>
              {isPending ? (
                <TicketDescriptionSkeleton />
              ) : details ? (
                <TicketDescription
                  attachments={details.attachments}
                  html={details.descriptionHtml}
                  key={ticket.jiraKey}
                />
              ) : (
                <p className="mt-5 text-muted-foreground text-sm">
                  No description.
                </p>
              )}
            </article>

            <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-t bg-muted/30 p-4 sm:w-60 sm:border-t-0 sm:border-l sm:pt-10">
              {ticket.status === "open" ? (
                <OpenTicketActions
                  isCodexConfigured={isCodexConfigured}
                  onStarted={() => onOpenChange(false)}
                  ticket={ticket}
                />
              ) : (ticket.status === "queued" ||
                  ticket.status === "triaging") &&
                ticket.latestRunId ? (
                <TicketRunActions
                  onCancelled={() => onOpenChange(false)}
                  runId={ticket.latestRunId}
                />
              ) : ticket.latestRunId ? (
                <div>
                  <h2 className="font-medium text-muted-foreground text-xs">
                    Actions
                  </h2>
                  <Button
                    className="mt-2 w-full justify-start"
                    nativeButton={false}
                    render={
                      <Link href={`/triage/runs/${ticket.latestRunId}`} />
                    }
                  >
                    <ClockCounterClockwiseIcon />
                    View run
                  </Button>
                </div>
              ) : null}
              <MetaRow
                label="Status"
                value={TICKET_STATUS_LABELS[ticket.status]}
              />
              {ticket.issueType && (
                <MetaRow label="Issue type" value={ticket.issueType} />
              )}
              <MetaRow
                label="Imported"
                value={formatDate(ticket._creationTime)}
              />
              <a
                className="mt-auto inline-flex items-center gap-1.5 text-muted-foreground text-xs hover:text-foreground"
                href={ticket.jiraUrl}
                rel="noopener noreferrer"
                target="_blank"
              >
                <ArrowSquareOutIcon className="size-3.5" />
                Open in Jira
              </a>
            </aside>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
