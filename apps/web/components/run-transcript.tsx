"use client"

import { useEffect, useMemo, useState } from "react"
import { useChat } from "@ai-sdk/react"
import { WorkflowChatTransport } from "@ai-sdk/workflow"
import {
  getToolName,
  isToolUIPart,
  type ChatTransport,
  type DynamicToolUIPart,
  type ToolUIPart,
} from "ai"
import { AnimatePresence, MotionConfig, motion } from "motion/react"
import type { TriageUIMessage, TriageUITools } from "@workspace/triage-agent"
import { z } from "zod"
import {
  BrainIcon,
  CaretRightIcon,
  CheckCircleIcon,
  FileTextIcon,
  FlagCheckeredIcon,
  GlobeIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PencilSimpleIcon,
  RobotIcon,
  SparkleIcon,
  TerminalIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
  WrenchIcon,
  type Icon,
} from "@phosphor-icons/react"
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble"
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker"
import { Message, MessageContent } from "@workspace/ui/components/message"
import { Response } from "@workspace/ui/components/response"
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller"
import { PixelLoader } from "@workspace/ui/components/pixel-loader"
import { cn } from "@workspace/ui/lib/utils"

import { formatDuration } from "@/lib/format-duration"
import { latestActivityAt } from "./latest-activity-at"

export { latestActivityAt } from "./latest-activity-at"

type Part = TriageUIMessage["parts"][number]
type TriageToolPart = ToolUIPart<TriageUITools> | DynamicToolUIPart
type ToolPartType = TriageToolPart["type"]
type ToolPartState = TriageToolPart["state"]

type ShellToolPart = Extract<
  TriageToolPart,
  { type: "tool-bash" | "tool-Monitor" }
>

type ActivityItem =
  | { kind: "tool"; key: string; part: TriageToolPart }
  | { kind: "reasoning"; key: string; text: string }

type Segment =
  | { kind: "text"; key: string; text: string }
  | { kind: "activity"; key: string; items: ActivityItem[] }

const LOADER_WORDS = [
  "Cooking",
  "Vibing",
  "Grinding",
  "Working",
  "Focusing",
  "Building",
]

const PENDING_TOOL_STATES = new Set<ToolPartState>([
  "input-streaming",
  "input-available",
  "approval-requested",
])

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
}

const LAYOUT_TRANSITION = {
  duration: 0.22,
  ease: [0.32, 0.72, 0, 1] as const,
}

const isPendingTool = (part: TriageToolPart) =>
  PENDING_TOOL_STATES.has(part.state)

const isFailedTool = (part: TriageToolPart) =>
  part.state === "output-error" || part.state === "output-denied"

const isShellPart = (part: TriageToolPart): part is ShellToolPart =>
  part.type === "tool-bash" || part.type === "tool-Monitor"

const basename = (path: string) => path.split("/").pop() || path

const hostname = (url: string) => {
  try {
    return new URL(url).hostname
  } catch {
    return url
  }
}

const fileLabel = (verb: string, path: string | undefined) =>
  path === undefined ? `${verb} a file` : `${verb} ${basename(path)}`

function describeToolPart(part: TriageToolPart): { icon: Icon; label: string } {
  switch (part.type) {
    case "tool-read":
      return {
        icon: FileTextIcon,
        label: fileLabel("Read", part.input?.file_path),
      }
    case "tool-write":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Wrote", part.input?.file_path),
      }
    case "tool-edit":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.file_path),
      }
    case "tool-NotebookEdit":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.notebook_path),
      }
    case "tool-bash":
    case "tool-Monitor":
      return {
        icon: TerminalIcon,
        label:
          part.input?.description ?? part.input?.command ?? "Ran a command",
      }
    case "tool-glob":
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Listed files matching ${part.input.pattern}`
          : "Listed files",
      }
    case "tool-grep":
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Searched for ${part.input.pattern}`
          : "Searched the code",
      }
    case "tool-webSearch":
      return {
        icon: GlobeIcon,
        label: part.input?.query
          ? `Searched the web for ${part.input.query}`
          : "Searched the web",
      }
    case "tool-WebFetch":
      return {
        icon: GlobeIcon,
        label: part.input?.url
          ? `Fetched ${hostname(part.input.url)}`
          : "Fetched a page",
      }
    case "tool-TodoWrite":
    case "tool-TaskCreate":
    case "tool-TaskUpdate":
      return { icon: ListChecksIcon, label: "Updated the plan" }
    case "tool-Skill":
      return {
        icon: SparkleIcon,
        label: part.input?.skill
          ? `Loaded the ${part.input.skill} skill`
          : "Loaded a skill",
      }
    case "tool-Agent":
      return {
        icon: RobotIcon,
        label: part.input?.description ?? "Ran a subagent",
      }
    case "tool-upload_artifact":
      return {
        icon: UploadSimpleIcon,
        label: part.input?.displayName
          ? `Uploaded ${part.input.displayName}`
          : "Uploaded an artifact",
      }
    case "tool-report_harness_feedback":
      return {
        icon: MegaphoneIcon,
        label: part.input?.summary
          ? `Reported harness feedback: ${part.input.summary}`
          : "Reported harness feedback",
      }
    case "tool-report_result":
      return { icon: FlagCheckeredIcon, label: "Submitted the triage result" }
    default:
      return { icon: WrenchIcon, label: getToolName(part) }
  }
}

const TOOL_SUMMARY_CATEGORIES: Partial<Record<ToolPartType, string>> = {
  "tool-read": "Read files",
  "tool-glob": "Explored files",
  "tool-grep": "Searched the code",
  "tool-bash": "Ran commands",
  "tool-Monitor": "Ran commands",
  "tool-edit": "Edited files",
  "tool-write": "Edited files",
  "tool-NotebookEdit": "Edited files",
  "tool-webSearch": "Browsed the web",
  "tool-WebFetch": "Browsed the web",
  "tool-TodoWrite": "Planned",
  "tool-TaskCreate": "Planned",
  "tool-TaskUpdate": "Planned",
  "tool-TaskList": "Planned",
  "tool-Skill": "Loaded skills",
  "tool-Agent": "Ran subagents",
  "tool-upload_artifact": "Uploaded artifacts",
  "tool-report_harness_feedback": "Reported harness feedback",
  "tool-report_result": "Reported the result",
}

function groupSummary(items: ActivityItem[]) {
  const labels: string[] = []
  for (const item of items) {
    const label =
      item.kind === "reasoning"
        ? "Thought"
        : (TOOL_SUMMARY_CATEGORIES[item.part.type] ?? "Used tools")
    if (!labels.includes(label)) labels.push(label)
  }
  const shown = labels.slice(0, 2).join(", ")
  return labels.length > 2 ? `${shown}…` : shown
}

const HIDDEN_OUTPUT_TYPES = new Set<ToolPartType>([
  "tool-read",
  "tool-glob",
  "tool-grep",
  "tool-webSearch",
  "tool-WebFetch",
  "tool-Skill",
  "tool-ToolSearch",
  "tool-TodoWrite",
  "tool-TaskCreate",
  "tool-TaskUpdate",
  "tool-TaskGet",
  "tool-TaskList",
  "tool-TaskOutput",
  "tool-TaskStop",
  "tool-ListMcpResources",
  "tool-ReadMcpResource",
])

function resolveToolParts(parts: Part[]): Map<string, TriageToolPart> {
  const resolved = new Map<string, TriageToolPart>()
  for (const part of parts) {
    if (!isToolUIPart(part)) continue
    const current = resolved.get(part.toolCallId)
    if (current !== undefined && isPendingTool(part) && !isPendingTool(current))
      continue
    resolved.set(part.toolCallId, part)
  }
  return resolved
}

function segmentParts(messageId: string, parts: Part[]): Segment[] {
  const segments: Segment[] = []
  const resolved = resolveToolParts(parts)
  const seenToolCallIds = new Set<string>()
  parts.forEach((part, index) => {
    const key = `${messageId}-${index}`
    if (part.type === "text") {
      if (part.text.trim().length === 0) return
      segments.push({ kind: "text", key, text: part.text })
      return
    }
    let item: ActivityItem | null = null
    if (part.type === "reasoning") {
      if (part.text.trim().length > 0)
        item = { kind: "reasoning", key, text: part.text }
    } else if (isToolUIPart(part)) {
      if (seenToolCallIds.has(part.toolCallId)) return
      seenToolCallIds.add(part.toolCallId)
      item = { kind: "tool", key, part: resolved.get(part.toolCallId) ?? part }
    }
    if (!item) return
    const last = segments[segments.length - 1]
    if (last?.kind === "activity") last.items.push(item)
    else segments.push({ kind: "activity", key, items: [item] })
  })
  return segments
}

const formatJson = (value: unknown) => {
  if (value === undefined) return "—"
  if (typeof value === "string") return value
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}

const shellOutputSchema = z
  .object({
    exitCode: z.number().optional().catch(undefined),
    stdout: z.string().optional().catch(undefined),
    stderr: z.string().optional().catch(undefined),
  })
  .catch({})

function parseShellOutput(value: unknown) {
  return shellOutputSchema.parse(value)
}

function Snippet({
  label,
  body,
  tone = "default",
}: {
  label: string
  body: string
  tone?: "default" | "destructive"
}) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <pre
        className={cn(
          "mt-1 max-h-72 overflow-auto rounded-md p-2 font-mono text-xs whitespace-pre-wrap",
          tone === "destructive"
            ? "bg-red-500/10 text-red-600"
            : "bg-muted/60 text-foreground"
        )}
      >
        {body}
      </pre>
    </div>
  )
}

function ShellPanel({ part }: { part: ShellToolPart }) {
  const output =
    part.state === "output-available" ? parseShellOutput(part.output) : {}
  const raw =
    part.state === "output-available" &&
    output.stdout === undefined &&
    output.stderr === undefined
      ? formatJson(part.output)
      : undefined
  return (
    <div className="mt-1 mb-2 rounded-lg bg-muted/50">
      <div className="px-3 pt-2 text-xs text-muted-foreground">Shell</div>
      <div className="max-h-80 space-y-2 overflow-y-auto px-3 py-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
        {part.input?.command !== undefined && <div>$ {part.input.command}</div>}
        {output.stdout !== undefined && output.stdout.length > 0 && (
          <div>{output.stdout}</div>
        )}
        {output.stderr !== undefined && output.stderr.length > 0 && (
          <div className="text-amber-700">{output.stderr}</div>
        )}
        {raw !== undefined && <div>{raw}</div>}
        {part.state === "output-error" && (
          <div className="text-red-600">
            {part.errorText ?? "Unknown error"}
          </div>
        )}
      </div>
      {output.exitCode !== undefined && (
        <div
          className={cn(
            "px-3 pb-2 text-right text-xs",
            output.exitCode === 0 ? "text-muted-foreground" : "text-red-600"
          )}
        >
          Exit code {output.exitCode}
        </div>
      )}
    </div>
  )
}

function ToolDetail({ part }: { part: TriageToolPart }) {
  if (isShellPart(part)) return <ShellPanel part={part} />
  return (
    <div className="mt-1 mb-2 space-y-2 rounded-lg bg-muted/50 p-2">
      <Snippet label="Input" body={formatJson(part.input)} />
      {part.state === "output-available" &&
        !HIDDEN_OUTPUT_TYPES.has(part.type) && (
          <Snippet label="Output" body={formatJson(part.output)} />
        )}
      {part.state === "output-error" && (
        <Snippet
          label="Error"
          body={part.errorText ?? "Unknown error"}
          tone="destructive"
        />
      )}
    </div>
  )
}

function AnimatedDisclosure({
  open,
  children,
}: {
  open: boolean
  children: React.ReactNode
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          className="overflow-hidden"
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={DISCLOSURE_TRANSITION}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function DisclosureCaret({ open }: { open: boolean }) {
  return (
    <motion.span
      className="flex size-3 shrink-0"
      initial={false}
      animate={{ rotate: open ? 90 : 0 }}
      transition={LAYOUT_TRANSITION}
    >
      <CaretRightIcon className="size-3" />
    </motion.span>
  )
}

function ToolRow({ part }: { part: TriageToolPart }) {
  const [open, setOpen] = useState(false)
  const { icon: RowIcon, label } = describeToolPart(part)
  const pending = isPendingTool(part)
  const failed = isFailedTool(part)
  return (
    <motion.div
      layout="position"
      className="min-w-0"
      initial={{ opacity: 0, y: -3 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -3 }}
      transition={LAYOUT_TRANSITION}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <RowIcon className="size-3.5 shrink-0" />
        <span
          className={cn(
            "min-w-0 truncate",
            pending && "shimmer",
            failed && "text-red-600"
          )}
        >
          {label}
        </span>
        {failed && (
          <WarningCircleIcon className="size-3.5 shrink-0 text-red-500" />
        )}
      </button>
      <AnimatedDisclosure open={open}>
        <ToolDetail part={part} />
      </AnimatedDisclosure>
    </motion.div>
  )
}

function ReasoningRow({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  const firstLine = text.trim().split("\n")[0] ?? ""
  return (
    <motion.div
      layout="position"
      className="min-w-0"
      initial={{ opacity: 0, y: -3 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -3 }}
      transition={LAYOUT_TRANSITION}
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <BrainIcon className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate italic">{firstLine}</span>
      </button>
      <AnimatedDisclosure open={open}>
        <p className="mt-1 mb-2 rounded-md border border-dashed bg-muted/30 p-2 text-xs leading-relaxed break-words whitespace-pre-wrap text-muted-foreground italic">
          {text}
        </p>
      </AnimatedDisclosure>
    </motion.div>
  )
}

function ActivityGroup({ items }: { items: ActivityItem[] }) {
  const live = items.some(
    (item) => item.kind === "tool" && isPendingTool(item.part)
  )
  const failed = items.some(
    (item) => item.kind === "tool" && isFailedTool(item.part)
  )
  const [toggled, setToggled] = useState<boolean | null>(null)
  const open = toggled ?? live
  return (
    <motion.div layout="position" transition={LAYOUT_TRANSITION}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setToggled(!open)}
        className="flex items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
      >
        <DisclosureCaret open={open} />
        <span className={cn(live && "shimmer")}>{groupSummary(items)}</span>
        <span className="text-muted-foreground/60 tabular-nums">
          {items.length}
        </span>
        {failed && <WarningCircleIcon className="size-3.5 text-red-500" />}
      </button>
      <AnimatedDisclosure open={open}>
        <div className="mt-2 ml-[5px] space-y-0.5 border-l pl-4">
          <AnimatePresence initial={false}>
            {items.map((item) =>
              item.kind === "tool" ? (
                <ToolRow key={item.key} part={item.part} />
              ) : (
                <ReasoningRow key={item.key} text={item.text} />
              )
            )}
          </AnimatePresence>
        </div>
      </AnimatedDisclosure>
    </motion.div>
  )
}

function UserPrompt({ text }: { text: string }) {
  const [expanded, setExpanded] = useState(false)
  const clampable = text.length > 400
  return (
    <Message align="end">
      <MessageContent>
        <Bubble variant="muted" align="end" className="max-w-[85%]">
          <BubbleContent className="rounded-lg px-3.5 py-2.5">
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
                type="button"
                onClick={() => setExpanded((value) => !value)}
                className="mt-1.5 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {expanded ? "Show less" : "Show more"}
              </button>
            )}
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  )
}

function TranscriptMessage({
  message,
  streaming,
}: {
  message: TriageUIMessage
  streaming: boolean
}) {
  if (message.role === "user") {
    const text = message.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n\n")
    return text.trim().length > 0 ? <UserPrompt text={text} /> : null
  }
  const segments = segmentParts(message.id, message.parts)
  if (segments.length === 0) return null
  return (
    <MotionConfig reducedMotion="user">
      <motion.div layout="position" className="flex flex-col gap-4">
        <AnimatePresence initial={false}>
          {segments.map((segment, index) => (
            <motion.div
              layout="position"
              key={segment.key}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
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
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </MotionConfig>
  )
}

function findFinalResponse(messages: TriageUIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i--) {
    const message = messages[i]
    if (!message || message.role === "user") continue
    const segments = segmentParts(message.id, message.parts)
    for (let j = segments.length - 1; j >= 0; j--) {
      const segment = segments[j]
      if (segment?.kind === "text") return segment
    }
  }
  return null
}

function WorkedForHeader({
  label,
  open,
  onToggle,
}: {
  label: string
  open: boolean
  onToggle: () => void
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="flex w-fit items-center gap-1.5 text-xs text-muted-foreground transition-colors hover:text-foreground"
    >
      <span>{label}</span>
      <CaretRightIcon
        className={cn(
          "size-3 shrink-0 transition-transform",
          open && "rotate-90"
        )}
      />
    </button>
  )
}

function createRunStreamConnection() {
  let controller: AbortController | null = null

  const boundTransport = () => {
    const signal = controller?.signal
    return new WorkflowChatTransport<TriageUIMessage>({
      api: "/api/triage/runs",
      fetch: (input, init) => fetch(input, { ...init, signal }),
    })
  }

  const transport: ChatTransport<TriageUIMessage> = {
    sendMessages: (options) => boundTransport().sendMessages(options),
    reconnectToStream: (options) => boundTransport().reconnectToStream(options),
  }

  return {
    transport,
    connect: () => {
      const current = new AbortController()
      controller = current
      return () => current.abort()
    },
  }
}

export function RunTranscript({
  workflowRunId,
  runStatus,
  runError,
  startedAt,
  workedForMs,
  onActivity,
  footer,
}: {
  workflowRunId: string
  runStatus: "queued" | "running" | "succeeded" | "failed" | "cancelled"
  runError?: string
  startedAt?: number
  workedForMs: number | null
  onActivity: (at: number) => void
  footer?: React.ReactNode
}) {
  const [connection] = useState(createRunStreamConnection)
  const [workOpen, setWorkOpen] = useState(false)
  const [loaderWord] = useState(
    () =>
      LOADER_WORDS[Math.floor(Math.random() * LOADER_WORDS.length)] ?? "Working"
  )

  useEffect(() => connection.connect(), [connection])

  const { messages, status, error } = useChat<TriageUIMessage>({
    id: workflowRunId,
    transport: connection.transport,
    resume: true,
    throttle: 100,
  })

  const lastActivityAt = useMemo(() => latestActivityAt(messages), [messages])

  useEffect(() => {
    if (lastActivityAt !== null) onActivity(lastActivityAt)
  }, [lastActivityAt, onActivity])

  const isStreaming = status === "submitted" || status === "streaming"
  const collapsed =
    runStatus === "succeeded" && !isStreaming && messages.length > 0
  const finalResponse = useMemo(
    () => (collapsed ? findFinalResponse(messages) : null),
    [collapsed, messages]
  )
  const workedLabel =
    workedForMs === null
      ? "Worked"
      : `Worked for ${formatDuration(workedForMs)}`

  return (
    <MessageScrollerProvider autoScroll defaultScrollPosition="end">
      <MessageScroller className="h-full">
        <MessageScrollerViewport>
          <MessageScrollerContent className="mx-auto w-full max-w-3xl gap-6 px-6 py-8">
            {messages.length === 0 &&
              !error &&
              (runStatus === "queued" || runStatus === "running") && (
                <Marker>
                  <MarkerContent className="shimmer">
                    Waiting for the first output from the agent…
                  </MarkerContent>
                </Marker>
              )}
            {collapsed && (
              <WorkedForHeader
                label={workedLabel}
                open={workOpen}
                onToggle={() => setWorkOpen((value) => !value)}
              />
            )}
            {(!collapsed || workOpen) &&
              messages.map((message, index) => (
                <MessageScrollerItem key={message.id} messageId={message.id}>
                  <TranscriptMessage
                    message={message}
                    streaming={isStreaming && index === messages.length - 1}
                  />
                </MessageScrollerItem>
              ))}
            {collapsed && !workOpen && finalResponse && (
              <Response key={finalResponse.key}>{finalResponse.text}</Response>
            )}
            {isStreaming && (
              <Marker>
                <MarkerContent>
                  <PixelLoader label={loaderWord} startedAt={startedAt} />
                </MarkerContent>
              </Marker>
            )}
            {error && (
              <Marker className="text-red-600">
                <MarkerIcon>
                  <WarningCircleIcon />
                </MarkerIcon>
                <MarkerContent>{error.message}</MarkerContent>
              </Marker>
            )}
            {runStatus === "failed" && (
              <Marker className="text-red-600">
                <MarkerIcon>
                  <WarningCircleIcon />
                </MarkerIcon>
                <MarkerContent>
                  {runError ?? "The run failed without an error message."}
                </MarkerContent>
              </Marker>
            )}
            {runStatus === "succeeded" &&
              !isStreaming &&
              (footer ?? (
                <Marker variant="separator">
                  <MarkerIcon>
                    <CheckCircleIcon className="text-emerald-600" />
                  </MarkerIcon>
                  <MarkerContent>Run finished</MarkerContent>
                </Marker>
              ))}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton />
      </MessageScroller>
    </MessageScrollerProvider>
  )
}
