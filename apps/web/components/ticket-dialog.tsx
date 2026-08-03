"use client"

import { useId, useLayoutEffect, useRef, useState, useTransition } from "react"
import { convexAction } from "@convex-dev/react-query"
import { useQuery } from "@tanstack/react-query"
import DOMPurify from "dompurify"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import Link from "next/link"
import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  ClockCounterClockwiseIcon,
  PaperclipIcon,
} from "@phosphor-icons/react"
import { api } from "@workspace/backend/convex/_generated/api"
import type { Doc, Id } from "@workspace/backend/convex/_generated/dataModel"
import type { ExecutionHarnessProvider } from "@workspace/triage-agent"
import { Button } from "@workspace/ui/components/button"
import {
  Dialog,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@workspace/ui/components/select"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu"
import { cn } from "@workspace/ui/lib/utils"

import { startTriage } from "@/app/triage/actions"
import { HarnessIcon } from "@/components/harness-icon"
import {
  CancelRunDialog,
  useCancelTriage,
} from "@/components/cancel-run-dialog"
import { TICKET_STATUS_LABELS } from "@/lib/triage/status"

const COLLAPSED_DESCRIPTION_HEIGHT = 300

const richText = cn(
  "text-sm leading-relaxed break-words",
  "[&_a]:underline [&_a]:underline-offset-2 [&_a:hover]:text-foreground",
  "[&_li]:mt-1 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-5",
  "[&_h1]:mt-4 [&_h1]:text-sm [&_h1]:font-semibold [&_h2]:mt-4 [&_h2]:text-sm [&_h2]:font-semibold [&_h3]:mt-3 [&_h3]:text-sm [&_h3]:font-medium",
  "[&_.panel]:border-none [&_code]:font-mono [&_code]:text-xs [&_pre]:mt-2 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:bg-muted/50 [&_pre]:p-3 [&_pre]:font-mono [&_pre]:text-xs",
  "[&_.jira-issue-macro]:inline-flex [&_.jira-issue-macro]:items-center [&_.jira-issue-macro]:gap-1.5 [&_.jira-issue-macro]:rounded-md [&_.jira-issue-macro]:bg-muted [&_.jira-issue-macro]:px-1.5 [&_.jira-issue-macro]:py-0.5 [&_.jira-issue-macro]:align-middle [&_.jira-issue-macro]:text-xs",
  "[&_a.jira-issue-macro-key]:font-medium [&_a.jira-issue-macro-key]:no-underline [&_a.jira-issue-macro-key:hover]:underline",
  "[&_.aui-lozenge]:text-muted-foreground",
  "[&_img]:max-w-full [&_img.icon]:inline [&_img.icon]:align-text-bottom [&_img:not(.icon)]:my-2 [&_img:not(.icon)]:rounded-md [&_img:not(.icon)]:border",
  "[&_blockquote]:mt-2 [&_blockquote]:border-l-2 [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground",
  "[&_table]:mt-2 [&_table]:border-collapse [&_td]:border [&_td]:p-1.5 [&_th]:border [&_th]:p-1.5"
)

const sanitize = (html: string) =>
  DOMPurify.sanitize(html, { ADD_ATTR: ["target"] })

const formatDate = (value: number) =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  })

const formatSize = (bytes: number) =>
  bytes >= 1048576
    ? `${(bytes / 1048576).toFixed(1)} MB`
    : `${Math.max(1, Math.round(bytes / 1024))} KB`

function MetaRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5 text-sm">{value}</div>
    </div>
  )
}

function TicketDescriptionSkeleton() {
  return (
    <section className="mt-6">
      <h3 className="text-xs font-medium text-muted-foreground">Description</h3>
      <div className="mt-3.5 space-y-3">
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-11/12 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-full animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-4/5 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-3/5 animate-pulse rounded bg-muted" />
      </div>
    </section>
  )
}

function TicketDescription({
  html,
  attachments,
}: {
  html: string
  attachments: Array<{
    fileName: string
    mimeType: string
    size: number
    url: string
  }>
}) {
  const contentRef = useRef<HTMLDivElement>(null)
  const [isExpanded, setIsExpanded] = useState(false)
  const [isTruncated, setIsTruncated] = useState(false)
  const [hasInteracted, setHasInteracted] = useState(false)
  const isExpandable = isTruncated || attachments.length > 0

  useLayoutEffect(() => {
    const content = contentRef.current
    if (!content) return

    const updateTruncation = () => {
      setIsTruncated(content.scrollHeight > COLLAPSED_DESCRIPTION_HEIGHT + 1)
    }

    setIsExpanded(false)
    updateTruncation()
    const observer = new ResizeObserver(updateTruncation)
    observer.observe(content)
    return () => observer.disconnect()
  }, [html])

  return (
    <MotionConfig reducedMotion="user">
      <section className="mt-6">
        <h3 className="text-xs font-medium text-muted-foreground">
          Description
        </h3>
        <motion.div
          className="relative mt-3 overflow-hidden"
          initial={false}
          animate={{
            height:
              isTruncated && !isExpanded
                ? COLLAPSED_DESCRIPTION_HEIGHT
                : "auto",
          }}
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
              <p className="text-sm text-muted-foreground">No description.</p>
            )}
          </div>
          <AnimatePresence>
            {!isExpanded && isTruncated && (
              <motion.div
                aria-hidden
                className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-linear-to-t from-background via-background/70 to-background/0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: hasInteracted ? 0.25 : 0 }}
              />
            )}
          </AnimatePresence>
        </motion.div>
        <AnimatePresence initial={false}>
          {isExpanded && attachments.length > 0 && (
            <motion.div
              className="overflow-hidden"
              initial={{ height: 0, marginTop: 0, opacity: 0 }}
              animate={{ height: "auto", marginTop: 20, opacity: 1 }}
              exit={{ height: 0, marginTop: 0, opacity: 0 }}
              transition={{ duration: 0.3, ease: [0.32, 0.72, 0, 1] }}
            >
              <h4 className="text-xs font-medium text-muted-foreground">
                Attachments
              </h4>
              <ul className="mt-2 space-y-1">
                {attachments.map((attachment) => (
                  <li key={attachment.url}>
                    <a
                      href={
                        attachment.mimeType.startsWith("image/")
                          ? `/attachment?url=${encodeURIComponent(attachment.url)}&name=${encodeURIComponent(attachment.fileName)}`
                          : attachment.url
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 text-sm hover:underline"
                    >
                      <PaperclipIcon className="size-3.5 text-muted-foreground" />
                      {attachment.fileName}
                      <span className="text-xs text-muted-foreground">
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
            type="button"
            className={cn(
              "mt-1.5 -ml-1.5 inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-muted-foreground transition-colors",
              "hover:bg-muted/60 hover:text-foreground"
            )}
            aria-expanded={isExpanded}
            onClick={() => {
              setHasInteracted(true)
              setIsExpanded((expanded) => !expanded)
            }}
          >
            <motion.span
              className="flex"
              initial={false}
              animate={{ rotate: isExpanded ? 180 : 0 }}
              transition={{ duration: 0.25 }}
            >
              <CaretDownIcon className="size-3" />
            </motion.span>
            {isExpanded ? "Show less" : "Show more"}
          </button>
        )}
      </section>
    </MotionConfig>
  )
}

function OpenTicketActions({
  ticket,
  isCodexConfigured,
  onStarted,
}: {
  ticket: Doc<"tickets">
  isCodexConfigured: boolean
  onStarted: () => void
}) {
  const [isStarting, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const codexAvailabilityDescriptionId = useId()

  const handleStart = (harness: ExecutionHarnessProvider) => {
    setError(null)
    startTransition(async () => {
      const result = await startTriage(ticket.jiraKey, harness)
      if (result.ok) {
        onStarted()
      } else {
        setError(result.error)
      }
    })
  }

  return (
    <div>
      <h2 className="text-xs font-medium text-muted-foreground">Actions</h2>
      <Select
        value={null}
        onValueChange={(harness) => {
          if (harness === "claude-code" || harness === "codex") {
            handleStart(harness)
          }
        }}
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
          <SelectItem value="codex" disabled={!isCodexConfigured}>
            <HarnessIcon provider="codex" />
            Codex
          </SelectItem>
        </SelectContent>
      </Select>
      {!isCodexConfigured && (
        <span id={codexAvailabilityDescriptionId} className="sr-only">
          Codex is unavailable because no credentials are configured.
        </span>
      )}
      {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
    </div>
  )
}

function TicketRunActions({
  ticket,
  runId,
  onCancelled,
}: {
  ticket: Doc<"tickets">
  runId: Id<"triageRuns">
  onCancelled: () => void
}) {
  const [isConfirming, setIsConfirming] = useState(false)
  const cancel = useCancelTriage(runId, () => {
    setIsConfirming(false)
    onCancelled()
  })

  return (
    <div>
      <h2 className="text-xs font-medium text-muted-foreground">Actions</h2>
      <div className="mt-2 flex w-full">
        <Button
          variant="secondary"
          className="min-w-0 flex-1 justify-start rounded-r-none"
          render={<Link href={`/triage/runs/${runId}`} />}
          nativeButton={false}
        >
          View
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger
            render={
              <Button
                variant="secondary"
                size="icon"
                className="rounded-l-none border-l"
              />
            }
            aria-label="Run actions"
            disabled={cancel.isPending}
          >
            <CaretDownIcon />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setIsConfirming(true)}
            >
              Cancel
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <CancelRunDialog
        open={isConfirming}
        onOpenChange={setIsConfirming}
        onConfirm={cancel.requestCancel}
        isPending={cancel.isPending}
        summary={ticket.summary}
      />
    </div>
  )
}

export function TicketDialog({
  isCodexConfigured,
  ticket,
  onOpenChange,
}: {
  isCodexConfigured: boolean
  ticket: Doc<"tickets"> | null
  onOpenChange: (open: boolean) => void
}) {
  const { data: details, isPending } = useQuery({
    ...convexAction(api.jira.issueDetails, {
      jiraKey: ticket?.jiraKey ?? "",
    }),
    enabled: ticket !== null,
  })

  return (
    <Dialog open={ticket !== null} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[85vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        {ticket && (
          <div className="flex min-h-80 w-full min-w-0 flex-1 flex-col overflow-hidden sm:flex-row">
            <article className="min-w-0 flex-1 overflow-y-auto p-6">
              <div className="font-mono text-xs text-muted-foreground">
                {ticket.jiraKey}
              </div>
              <DialogTitle className="mt-2 text-base leading-snug font-semibold">
                {ticket.summary}
              </DialogTitle>
              {isPending ? (
                <TicketDescriptionSkeleton />
              ) : details ? (
                <TicketDescription
                  key={ticket.jiraKey}
                  html={details.descriptionHtml}
                  attachments={details.attachments}
                />
              ) : (
                <p className="mt-5 text-sm text-muted-foreground">
                  No description.
                </p>
              )}
            </article>

            <aside className="flex w-full shrink-0 flex-col gap-5 overflow-y-auto border-t bg-muted/30 p-4 sm:w-60 sm:border-t-0 sm:border-l sm:pt-10">
              {ticket.status === "open" ? (
                <OpenTicketActions
                  ticket={ticket}
                  isCodexConfigured={isCodexConfigured}
                  onStarted={() => onOpenChange(false)}
                />
              ) : (ticket.status === "queued" ||
                  ticket.status === "triaging") &&
                ticket.latestRunId ? (
                <TicketRunActions
                  ticket={ticket}
                  runId={ticket.latestRunId}
                  onCancelled={() => onOpenChange(false)}
                />
              ) : ticket.latestRunId ? (
                <div>
                  <h2 className="text-xs font-medium text-muted-foreground">
                    Actions
                  </h2>
                  <Button
                    className="mt-2 w-full justify-start"
                    render={
                      <Link href={`/triage/runs/${ticket.latestRunId}`} />
                    }
                    nativeButton={false}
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
                href={ticket.jiraUrl}
                target="_blank"
                rel="noreferrer"
                className="mt-auto inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
              >
                <ArrowSquareOutIcon className="size-3.5" />
                Open in Jira
              </a>
            </aside>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
