"use client";

import {
  BrainIcon,
  CaretRightIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { z } from "zod";

import {
  type ActivityItem,
  isFailedTool,
  isPendingTool,
  isShellPart,
  type ShellToolPart,
  type TriageToolPart,
} from "./parts";
import {
  describeToolPart,
  groupSummary,
  HIDDEN_OUTPUT_TYPES,
} from "./tool-presentation";

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

export const LAYOUT_TRANSITION = {
  duration: 0.22,
  ease: [0.32, 0.72, 0, 1] as const,
};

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

export function ActivityGroup({ items }: { items: ActivityItem[] }) {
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
