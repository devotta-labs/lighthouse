"use client";

import {
  BrainIcon,
  CaretRightIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { cn } from "@workspace/ui/lib/utils";
import { AnimatePresence, m } from "motion/react";
import { useState } from "react";
import { z } from "zod";

import { LAYOUT_TRANSITION } from "./animation";
import type { ActivityItem, ShellToolPart, TriageToolPart } from "./parts";
import { isFailedTool, isPendingTool, isShellPart } from "./parts";
import {
  describeToolPart,
  groupSummary,
  HIDDEN_OUTPUT_TYPES,
} from "./tool-presentation";

const isText = (
  value: TriageToolPart["input"] | TriageToolPart["output"]
): value is string => typeof value === "string";

const DISCLOSURE_TRANSITION = {
  duration: 0.24,
  ease: [0.32, 0.72, 0, 1] as const,
};

const formatJson = (
  value: TriageToolPart["input"] | TriageToolPart["output"]
) => {
  if (value === undefined) {
    return "—";
  }

  if (isText(value)) {
    return value;
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
};

/* eslint-disable github/no-then, promise/prefer-await-to-then -- Zod catch defines a schema fallback and requires its argument. */
const shellOutputSchema = z
  .object({
    exitCode: z.number().optional().catch(undefined),
    stderr: z.string().optional().catch(undefined),
    stdout: z.string().optional().catch(undefined),
  })
  .catch({});
/* eslint-enable github/no-then, promise/prefer-await-to-then */

const Snippet = ({
  label,
  body,
  tone = "default",
}: {
  label: string;
  body: string;
  tone?: "default" | "destructive";
}) => (
  <div>
    <div className="text-muted-foreground text-xs">{label}</div>
    <pre
      className={cn(
        "mt-1 max-h-72 overflow-auto rounded-md p-2 font-mono text-xs whitespace-pre-wrap",
        tone === "destructive"
          ? "bg-destructive/10 text-destructive"
          : "bg-muted/60 text-foreground"
      )}
    >
      {body}
    </pre>
  </div>
);

const ShellPanel = ({ part }: { part: ShellToolPart }) => {
  const output =
    part.state === "output-available"
      ? shellOutputSchema.parse(part.output)
      : {};

  const raw =
    part.state === "output-available" &&
    output.stdout === undefined &&
    output.stderr === undefined
      ? formatJson(part.output)
      : undefined;

  return (
    <div className="bg-muted/50 mt-1 mb-2 rounded-lg">
      <div className="text-muted-foreground px-3 pt-2 text-xs">Shell</div>
      <div className="max-h-80 space-y-2 overflow-y-auto px-3 py-2 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap">
        {part.input?.command !== undefined && <div>$ {part.input.command}</div>}
        {output.stdout !== undefined && output.stdout.length > 0 && (
          <div>{output.stdout}</div>
        )}
        {output.stderr !== undefined && output.stderr.length > 0 && (
          <div className="text-warning">{output.stderr}</div>
        )}
        {raw !== undefined && <div>{raw}</div>}
        {part.state === "output-error" && (
          <div className="text-destructive">
            {part.errorText ?? "Unknown error"}
          </div>
        )}
      </div>
      {output.exitCode !== undefined && (
        <div
          className={cn(
            "px-3 pb-2 text-right text-xs",
            output.exitCode === 0 ? "text-muted-foreground" : "text-destructive"
          )}
        >
          Exit code {output.exitCode}
        </div>
      )}
    </div>
  );
};

const ToolDetail = ({ part }: { part: TriageToolPart }) => {
  if (isShellPart(part)) {
    return <ShellPanel part={part} />;
  }

  return (
    <div className="bg-muted/50 mt-1 mb-2 space-y-2 rounded-lg p-2">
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
};

const AnimatedDisclosure = ({
  open,
  children,
}: {
  open: boolean;
  children: React.ReactNode;
}) => (
  <AnimatePresence initial={false}>
    {open && (
      <m.div
        layout
        animate={{ opacity: 1 }}
        className="overflow-hidden"
        exit={{ opacity: 0 }}
        initial={{ opacity: 0 }}
        transition={DISCLOSURE_TRANSITION}
      >
        {children}
      </m.div>
    )}
  </AnimatePresence>
);

const DisclosureCaret = ({ open }: { open: boolean }) => (
  <m.span
    animate={{ rotate: open ? 90 : 0 }}
    className="flex size-3 shrink-0"
    initial={false}
    transition={LAYOUT_TRANSITION}
  >
    <CaretRightIcon className="size-3" />
  </m.span>
);

const ToolRow = ({ part }: { part: TriageToolPart }) => {
  const [open, setOpen] = useState(false);
  const { icon: RowIcon, label } = describeToolPart(part);
  const pending = isPendingTool(part);
  const failed = isFailedTool(part);

  return (
    <m.div
      animate={{ opacity: 1, y: 0 }}
      className="min-w-0"
      exit={{ opacity: 0, y: -3 }}
      initial={{ opacity: 0, y: -3 }}
      layout="position"
      transition={LAYOUT_TRANSITION}
    >
      <button
        aria-expanded={open}
        className="text-muted-foreground hover:text-foreground flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs transition-colors"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <RowIcon className="size-3.5 shrink-0" />
        <span
          className={cn(
            "min-w-0 truncate",
            pending && "shimmer",
            failed && "text-destructive"
          )}
        >
          {label}
        </span>
        {failed && (
          <WarningCircleIcon className="text-destructive size-3.5 shrink-0" />
        )}
      </button>
      <AnimatedDisclosure open={open}>
        <ToolDetail part={part} />
      </AnimatedDisclosure>
    </m.div>
  );
};

const ReasoningRow = ({ text }: { text: string }) => {
  const [open, setOpen] = useState(false);
  const firstLine = text.trim().split("\n")[0] ?? "";

  return (
    <m.div
      animate={{ opacity: 1, y: 0 }}
      className="min-w-0"
      exit={{ opacity: 0, y: -3 }}
      initial={{ opacity: 0, y: -3 }}
      layout="position"
      transition={LAYOUT_TRANSITION}
    >
      <button
        aria-expanded={open}
        className="text-muted-foreground hover:text-foreground flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-xs transition-colors"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <BrainIcon className="size-3.5 shrink-0" />
        <span className="min-w-0 truncate italic">{firstLine}</span>
      </button>
      <AnimatedDisclosure open={open}>
        <p className="bg-muted/30 text-muted-foreground mt-1 mb-2 rounded-md border border-dashed p-2 text-xs leading-relaxed break-words whitespace-pre-wrap italic">
          {text}
        </p>
      </AnimatedDisclosure>
    </m.div>
  );
};

export const ActivityGroup = ({ items }: { items: ActivityItem[] }) => {
  const live = items.some(
    (item) => item.kind === "tool" && isPendingTool(item.part)
  );

  const failed = items.some(
    (item) => item.kind === "tool" && isFailedTool(item.part)
  );

  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? live;

  return (
    <m.div layout="position" transition={LAYOUT_TRANSITION}>
      <button
        aria-expanded={open}
        className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-xs transition-colors"
        onClick={() => setToggled(!open)}
        type="button"
      >
        <DisclosureCaret open={open} />
        <span className={cn(live && "shimmer")}>{groupSummary(items)}</span>
        <span className="text-muted-foreground/60 tabular-nums">
          {items.length}
        </span>
        {failed && <WarningCircleIcon className="text-destructive size-3.5" />}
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
    </m.div>
  );
};
