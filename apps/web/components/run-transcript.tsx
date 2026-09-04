"use client";

import { useChat } from "@ai-sdk/react";
import { WorkflowChatTransport } from "@ai-sdk/workflow";
import {
  BrainIcon,
  CaretRightIcon,
  CheckCircleIcon,
  CheckIcon,
  CopyIcon,
  FileTextIcon,
  FlagCheckeredIcon,
  GlobeIcon,
  type Icon,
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
} from "@phosphor-icons/react";
import type {
  TriageUIMessage,
  TriageUITools,
  VerifierUITools,
} from "@workspace/triage-agent";
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { Message, MessageContent } from "@workspace/ui/components/message";
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@workspace/ui/components/message-scroller";
import { PixelLoader } from "@workspace/ui/components/pixel-loader";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import {
  type ChatTransport,
  type DynamicToolUIPart,
  getToolName,
  isToolUIPart,
  type ToolUIPart,
} from "ai";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { z } from "zod";

import { formatDuration } from "@/lib/format-duration";

type Part = TriageUIMessage["parts"][number];
type TriageToolPart =
  | ToolUIPart<TriageUITools & VerifierUITools>
  | DynamicToolUIPart;
type ToolPartType = TriageToolPart["type"];
type ToolPartState = TriageToolPart["state"];

type ShellToolPart = Extract<
  TriageToolPart,
  { type: "tool-bash" | "tool-Monitor" }
>;

type ActivityItem =
  | { kind: "tool"; key: string; part: TriageToolPart }
  | { kind: "reasoning"; key: string; text: string };

type Segment =
  | { kind: "text"; key: string; text: string }
  | { kind: "activity"; key: string; items: ActivityItem[] };

const LOADER_WORDS = [
  "Cooking",
  "Vibing",
  "Grinding",
  "Working",
  "Focusing",
  "Building",
];

const PENDING_TOOL_STATES = new Set<ToolPartState>([
  "input-streaming",
  "input-available",
  "approval-requested",
]);

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

const LAYOUT_TRANSITION = {
  duration: 0.22,
  ease: [0.32, 0.72, 0, 1] as const,
};

const COPY_CONFIRMATION_MS = 1500;

const isPendingTool = (part: TriageToolPart) =>
  PENDING_TOOL_STATES.has(part.state);

const isFailedTool = (part: TriageToolPart) =>
  part.state === "output-error" || part.state === "output-denied";

const isShellPart = (part: TriageToolPart): part is ShellToolPart =>
  part.type === "tool-bash" || part.type === "tool-Monitor";

const basename = (path: string) => path.split("/").pop() || path;

const hostname = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

const fileLabel = (verb: string, path: string | undefined) =>
  path === undefined ? `${verb} a file` : `${verb} ${basename(path)}`;

function describeToolPart(part: TriageToolPart): { icon: Icon; label: string } {
  switch (part.type) {
    case "tool-read":
      return {
        icon: FileTextIcon,
        label: fileLabel("Read", part.input?.file_path),
      };
    case "tool-write":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Wrote", part.input?.file_path),
      };
    case "tool-edit":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.file_path),
      };
    case "tool-NotebookEdit":
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.notebook_path),
      };
    case "tool-bash":
    case "tool-Monitor":
      return {
        icon: TerminalIcon,
        label:
          part.input?.description ?? part.input?.command ?? "Ran a command",
      };
    case "tool-glob":
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Listed files matching ${part.input.pattern}`
          : "Listed files",
      };
    case "tool-grep":
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Searched for ${part.input.pattern}`
          : "Searched the code",
      };
    case "tool-webSearch":
      return {
        icon: GlobeIcon,
        label: part.input?.query
          ? `Searched the web for ${part.input.query}`
          : "Searched the web",
      };
    case "tool-WebFetch":
      return {
        icon: GlobeIcon,
        label: part.input?.url
          ? `Fetched ${hostname(part.input.url)}`
          : "Fetched a page",
      };
    case "tool-TodoWrite":
    case "tool-TaskCreate":
    case "tool-TaskUpdate":
      return { icon: ListChecksIcon, label: "Updated the plan" };
    case "tool-Skill":
      return {
        icon: SparkleIcon,
        label: part.input?.skill
          ? `Loaded the ${part.input.skill} skill`
          : "Loaded a skill",
      };
    case "tool-Agent":
      return {
        icon: RobotIcon,
        label: part.input?.description ?? "Ran a subagent",
      };
    case "tool-upload_artifact":
      return {
        icon: UploadSimpleIcon,
        label: part.input?.displayName
          ? `Uploaded ${part.input.displayName}`
          : "Uploaded an artifact",
      };
    case "tool-report_harness_feedback":
      return {
        icon: MegaphoneIcon,
        label: part.input?.summary
          ? `Reported harness feedback: ${part.input.summary}`
          : "Reported harness feedback",
      };
    case "tool-report_result":
      return { icon: FlagCheckeredIcon, label: "Submitted the triage result" };
    case "tool-report_verdict":
      return {
        icon: FlagCheckeredIcon,
        label: "Submitted the verifier verdict",
      };
    default:
      return { icon: WrenchIcon, label: getToolName(part) };
  }
}

const TOOL_SUMMARY_CATEGORIES: Partial<Record<ToolPartType, string>> = {
  "tool-Agent": "Ran subagents",
  "tool-bash": "Ran commands",
  "tool-edit": "Edited files",
  "tool-glob": "Explored files",
  "tool-grep": "Searched the code",
  "tool-Monitor": "Ran commands",
  "tool-NotebookEdit": "Edited files",
  "tool-read": "Read files",
  "tool-report_harness_feedback": "Reported harness feedback",
  "tool-report_result": "Reported the result",
  "tool-report_verdict": "Reported the verdict",
  "tool-Skill": "Loaded skills",
  "tool-TaskCreate": "Planned",
  "tool-TaskList": "Planned",
  "tool-TaskUpdate": "Planned",
  "tool-TodoWrite": "Planned",
  "tool-upload_artifact": "Uploaded artifacts",
  "tool-WebFetch": "Browsed the web",
  "tool-webSearch": "Browsed the web",
  "tool-write": "Edited files",
};

function groupSummary(items: ActivityItem[]) {
  const labels: string[] = [];
  for (const item of items) {
    const label =
      item.kind === "reasoning"
        ? "Thought"
        : (TOOL_SUMMARY_CATEGORIES[item.part.type] ?? "Used tools");
    if (!labels.includes(label)) {
      labels.push(label);
    }
  }
  const shown = labels.slice(0, 2).join(", ");
  return labels.length > 2 ? `${shown}…` : shown;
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
]);

function resolveToolParts(parts: Part[]): Map<string, TriageToolPart> {
  const resolved = new Map<string, TriageToolPart>();
  for (const part of parts) {
    if (!isToolUIPart(part)) {
      continue;
    }
    const current = resolved.get(part.toolCallId);
    if (
      current !== undefined &&
      isPendingTool(part) &&
      !isPendingTool(current)
    ) {
      continue;
    }
    resolved.set(part.toolCallId, part);
  }
  return resolved;
}

function segmentParts(messageId: string, parts: Part[]): Segment[] {
  const segments: Segment[] = [];
  const resolved = resolveToolParts(parts);
  const seenToolCallIds = new Set<string>();
  parts.forEach((part, index) => {
    const key = `${messageId}-${index}`;
    if (part.type === "text") {
      if (part.text.trim().length === 0) {
        return;
      }
      segments.push({ key, kind: "text", text: part.text });
      return;
    }
    let item: ActivityItem | null = null;
    if (part.type === "reasoning") {
      if (part.text.trim().length > 0) {
        item = { key, kind: "reasoning", text: part.text };
      }
    } else if (isToolUIPart(part)) {
      if (seenToolCallIds.has(part.toolCallId)) {
        return;
      }
      seenToolCallIds.add(part.toolCallId);
      item = { key, kind: "tool", part: resolved.get(part.toolCallId) ?? part };
    }
    if (!item) {
      return;
    }
    const last = segments.at(-1);
    if (last?.kind === "activity") {
      last.items.push(item);
    } else {
      segments.push({ items: [item], key, kind: "activity" });
    }
  });
  return segments;
}

const formatJson = (value: unknown) => {
  if (value === undefined) {
    return "—";
  }
  if (typeof value === "string") {
    return value;
  }
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

const shellOutputSchema = z
  .object({
    exitCode: z.number().optional().catch(undefined),
    stderr: z.string().optional().catch(undefined),
    stdout: z.string().optional().catch(undefined),
  })
  .catch({});

function parseShellOutput(value: unknown) {
  return shellOutputSchema.parse(value);
}

function Snippet({
  label,
  body,
  tone = "default",
}: {
  label: string;
  body: string;
  tone?: "default" | "destructive";
}) {
  return (
    <div>
      <div className="text-muted-foreground text-xs">{label}</div>
      <pre
        className={cn(
          "mt-1 max-h-72 overflow-auto whitespace-pre-wrap rounded-md p-2 font-mono text-xs",
          tone === "destructive"
            ? "bg-red-500/10 text-red-600"
            : "bg-muted/60 text-foreground"
        )}
      >
        {body}
      </pre>
    </div>
  );
}

function ShellPanel({ part }: { part: ShellToolPart }) {
  const output =
    part.state === "output-available" ? parseShellOutput(part.output) : {};
  const raw =
    part.state === "output-available" &&
    output.stdout === undefined &&
    output.stderr === undefined
      ? formatJson(part.output)
      : undefined;
  return (
    <div className="mt-1 mb-2 rounded-lg bg-muted/50">
      <div className="px-3 pt-2 text-muted-foreground text-xs">Shell</div>
      <div className="max-h-80 space-y-2 overflow-y-auto whitespace-pre-wrap break-words px-3 py-2 font-mono text-xs leading-relaxed">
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
  );
}

function ToolDetail({ part }: { part: TriageToolPart }) {
  if (isShellPart(part)) {
    return <ShellPanel part={part} />;
  }
  return (
    <div className="mt-1 mb-2 space-y-2 rounded-lg bg-muted/50 p-2">
      <Snippet body={formatJson(part.input)} label="Input" />
      {part.state === "output-available" &&
        !HIDDEN_OUTPUT_TYPES.has(part.type) && (
          <Snippet body={formatJson(part.output)} label="Output" />
        )}
      {part.state === "output-error" && (
        <Snippet
          body={part.errorText ?? "Unknown error"}
          label="Error"
          tone="destructive"
        />
      )}
    </div>
  );
}

function AnimatedDisclosure({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) {
  return (
    <AnimatePresence initial={false}>
      {open && (
        <motion.div
          animate={{ height: "auto", opacity: 1 }}
          className="overflow-hidden"
          exit={{ height: 0, opacity: 0 }}
          initial={{ height: 0, opacity: 0 }}
          transition={DISCLOSURE_TRANSITION}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function DisclosureCaret({ open }: { open: boolean }) {
  return (
    <motion.span
      animate={{ rotate: open ? 90 : 0 }}
      className="flex size-3 shrink-0"
      initial={false}
      transition={LAYOUT_TRANSITION}
    >
      <CaretRightIcon className="size-3" />
    </motion.span>
  );
}

function ToolRow({ part }: { part: TriageToolPart }) {
  const [open, setOpen] = useState(false);
  const { icon: RowIcon, label } = describeToolPart(part);
  const pending = isPendingTool(part);
  const failed = isFailedTool(part);
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="min-w-0"
      exit={{ opacity: 0, y: -3 }}
      initial={{ opacity: 0, y: -3 }}
      layout="position"
      transition={LAYOUT_TRANSITION}
    >
      <button
        aria-expanded={open}
        className="flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-muted-foreground text-xs transition-colors hover:text-foreground"
        onClick={() => setOpen((value) => !value)}
        type="button"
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
  );
}

function ReasoningRow({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const firstLine = text.trim().split("\n")[0] ?? "";
  return (
    <motion.div
      animate={{ opacity: 1, y: 0 }}
      className="min-w-0"
      exit={{ opacity: 0, y: -3 }}
      initial={{ opacity: 0, y: -3 }}
      layout="position"
      transition={LAYOUT_TRANSITION}
    >
      <button
        aria-expanded={open}
        className="flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-muted-foreground text-xs transition-colors hover:text-foreground"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <BrainIcon className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate italic">{firstLine}</span>
      </button>
      <AnimatedDisclosure open={open}>
        <p className="mt-1 mb-2 whitespace-pre-wrap break-words rounded-md border border-dashed bg-muted/30 p-2 text-muted-foreground text-xs italic leading-relaxed">
          {text}
        </p>
      </AnimatedDisclosure>
    </motion.div>
  );
}

function ActivityGroup({ items }: { items: ActivityItem[] }) {
  const live = items.some(
    (item) => item.kind === "tool" && isPendingTool(item.part)
  );
  const failed = items.some(
    (item) => item.kind === "tool" && isFailedTool(item.part)
  );
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? live;
  return (
    <motion.div layout="position" transition={LAYOUT_TRANSITION}>
      <button
        aria-expanded={open}
        className="flex items-center gap-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground"
        onClick={() => setToggled(!open)}
        type="button"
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
  );
}

export function UserPrompt({ text }: { text: string }) {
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
            <BubbleContent className="rounded-lg px-3.5 py-2.5">
              <p
                className={cn(
                  "whitespace-pre-wrap break-words text-sm leading-relaxed",
                  clampable && !expanded && "line-clamp-6"
                )}
              >
                {text}
              </p>
              {clampable && (
                <button
                  className="mt-1.5 font-medium text-muted-foreground text-xs transition-colors hover:text-foreground"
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
            className="mr-2 flex size-5 items-center justify-center rounded-sm text-muted-foreground/60 transition-colors hover:bg-muted hover:text-foreground"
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
}

export function TranscriptMessage({
  message,
  streaming,
}: {
  message: TriageUIMessage;
  streaming: boolean;
}) {
  if (message.role === "user") {
    const text = message.parts
      .filter((part) => part.type === "text")
      .map((part) => part.text)
      .join("\n\n");
    return text.trim().length > 0 ? <UserPrompt text={text} /> : null;
  }
  const segments = segmentParts(message.id, message.parts);
  if (segments.length === 0) {
    return null;
  }
  return (
    <MotionConfig reducedMotion="user">
      <motion.div className="flex flex-col gap-4" layout="position">
        <AnimatePresence initial={false}>
          {segments.map((segment, index) => (
            <motion.div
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
            </motion.div>
          ))}
        </AnimatePresence>
      </motion.div>
    </MotionConfig>
  );
}

export function findFinalResponse(messages: TriageUIMessage[]) {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (!message || message.role === "user") {
      continue;
    }
    const segments = segmentParts(message.id, message.parts);
    for (let j = segments.length - 1; j >= 0; j -= 1) {
      const segment = segments[j];
      if (segment?.kind === "text") {
        return segment;
      }
    }
  }
  return null;
}

export function WorkedForHeader({
  label,
  open,
  onToggle,
}: {
  label: string;
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      className="flex w-fit items-center gap-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground"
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
}

export function createTranscriptStreamConnection(api: string) {
  let controller: AbortController | null = null;

  const boundTransport = () => {
    const signal = controller?.signal;
    return new WorkflowChatTransport<TriageUIMessage>({
      api,
      fetch: (input, init) => fetch(input, { ...init, signal }),
    });
  };

  const transport: ChatTransport<TriageUIMessage> = {
    reconnectToStream: (options) => boundTransport().reconnectToStream(options),
    sendMessages: (options) => boundTransport().sendMessages(options),
  };

  return {
    connect: () => {
      const current = new AbortController();
      controller = current;
      return () => current.abort();
    },
    transport,
  };
}

export function RunTranscript({
  workflowRunId,
  runStatus,
  runError,
  startedAt,
  workedForMs,
  footer,
  stage,
}: {
  workflowRunId: string;
  runStatus: "queued" | "running" | "cancelling" | "succeeded" | "failed";
  runError?: string;
  startedAt?: number;
  workedForMs: number | null;
  footer?: React.ReactNode;
  stage: "verifier" | "triage";
}) {
  const [connection] = useState(() =>
    createTranscriptStreamConnection(`/api/triage/stages/${stage}`)
  );
  const [workOpen, setWorkOpen] = useState(false);
  const [loaderWord] = useState(
    () =>
      LOADER_WORDS[Math.floor(Math.random() * LOADER_WORDS.length)] ?? "Working"
  );

  useEffect(() => connection.connect(), [connection]);

  const { messages, status, error } = useChat<TriageUIMessage>({
    id: workflowRunId,
    resume: true,
    throttle: 100,
    transport: connection.transport,
  });

  const isStreaming = status === "submitted" || status === "streaming";
  const collapsed =
    runStatus === "succeeded" && !isStreaming && messages.length > 0;
  const finalResponse = useMemo(
    () => (collapsed ? findFinalResponse(messages) : null),
    [collapsed, messages]
  );
  const workedLabel =
    workedForMs === null
      ? "Worked"
      : `Worked for ${formatDuration(workedForMs)}`;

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
                onToggle={() => setWorkOpen((value) => !value)}
                open={workOpen}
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
  );
}
