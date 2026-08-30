"use client";

import {
  BracketsCurlyIcon,
  CaretRightIcon,
  FileTextIcon,
  GlobeIcon,
  type Icon,
  ImageSquareIcon,
  MagnifyingGlassIcon,
  PencilSimpleIcon,
  TableIcon,
  TerminalIcon,
  UploadSimpleIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Bubble, BubbleContent } from "@workspace/ui/components/bubble";
import {
  Marker,
  MarkerContent,
  MarkerIcon,
} from "@workspace/ui/components/marker";
import { Message, MessageContent } from "@workspace/ui/components/message";
import { PixelLoader } from "@workspace/ui/components/pixel-loader";
import { Response } from "@workspace/ui/components/response";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";
import type {
  ActivityEntry,
  ActivityIconKey,
  ArtifactKind,
  RunArtifact,
  TurnBlock,
} from "./run-fixture";

const ACTIVITY_ICONS: Record<ActivityIconKey, Icon> = {
  browser: GlobeIcon,
  edit: PencilSimpleIcon,
  file: FileTextIcon,
  search: MagnifyingGlassIcon,
  terminal: TerminalIcon,
  upload: UploadSimpleIcon,
};

export const ARTIFACT_ICONS: Record<ArtifactKind, Icon> = {
  csv: TableIcon,
  image: ImageSquareIcon,
  json: BracketsCurlyIcon,
  log: FileTextIcon,
};

function ActivityRow({ entry }: { entry: ActivityEntry }) {
  const [open, setOpen] = useState(false);
  const RowIcon = ACTIVITY_ICONS[entry.icon];
  return (
    <div className="min-w-0">
      <button
        aria-expanded={open}
        className="flex w-full min-w-0 items-center gap-2 py-0.5 text-left text-muted-foreground text-xs transition-colors hover:text-foreground"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        <RowIcon className="size-3.5 shrink-0" />
        <span className={cn("min-w-0 truncate", entry.pending && "shimmer")}>
          {entry.label}
        </span>
      </button>
      {open && entry.detail !== undefined && (
        <pre className="mt-1 mb-2 max-h-72 overflow-auto whitespace-pre-wrap rounded-md bg-muted/50 p-2 font-mono text-xs">
          {entry.detail}
        </pre>
      )}
    </div>
  );
}

export function ActivityBlock({
  summary,
  entries,
  live,
}: {
  summary: string;
  entries: ActivityEntry[];
  live: boolean;
}) {
  const [toggled, setToggled] = useState<boolean | null>(null);
  const open = toggled ?? live;
  return (
    <div>
      <button
        aria-expanded={open}
        className="flex items-center gap-1.5 text-muted-foreground text-xs transition-colors hover:text-foreground"
        onClick={() => setToggled(!open)}
        type="button"
      >
        <CaretRightIcon
          className={cn(
            "size-3 shrink-0 transition-transform",
            open && "rotate-90"
          )}
        />
        <span className={cn(live && "shimmer")}>{summary}</span>
        <span className="text-muted-foreground/60 tabular-nums">
          {entries.length}
        </span>
      </button>
      {open && (
        <div className="mt-2 ml-[5px] space-y-0.5 border-l pl-4">
          {entries.map((entry) => (
            <ActivityRow entry={entry} key={entry.label} />
          ))}
        </div>
      )}
    </div>
  );
}

export function PromptBubble({ text }: { text: string }) {
  return (
    <Message align="end">
      <MessageContent>
        <Bubble align="end" className="max-w-[85%]" variant="muted">
          <BubbleContent className="rounded-lg px-3.5 py-2.5">
            <p className="whitespace-pre-wrap break-words text-sm leading-relaxed">
              {text}
            </p>
          </BubbleContent>
        </Bubble>
      </MessageContent>
    </Message>
  );
}

export function TurnBlocks({
  blocks,
  streaming,
}: {
  blocks: TurnBlock[];
  streaming: boolean;
}) {
  return (
    <div className="flex flex-col gap-4">
      {blocks.map((block) =>
        block.kind === "response" ? (
          <Response key={block.text.slice(0, 24)}>{block.text}</Response>
        ) : (
          <ActivityBlock
            entries={block.entries}
            key={block.summary}
            live={streaming}
            summary={block.summary}
          />
        )
      )}
      {streaming && (
        <Marker>
          <MarkerContent>
            <PixelLoader label="Working" />
          </MarkerContent>
        </Marker>
      )}
    </div>
  );
}

export function FailureMarker({ text }: { text: string }) {
  return (
    <Marker className="text-red-600">
      <MarkerIcon>
        <WarningCircleIcon />
      </MarkerIcon>
      <MarkerContent>{text}</MarkerContent>
    </Marker>
  );
}

export function ArtifactChip({
  artifact,
  className,
}: {
  artifact: RunArtifact;
  className?: string;
}) {
  const ChipIcon = ARTIFACT_ICONS[artifact.kind];
  return (
    <button
      className={cn(
        "inline-flex items-center gap-1.5 border bg-background px-2 py-1 text-xs transition-colors hover:bg-accent",
        className
      )}
      type="button"
    >
      <ChipIcon className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate font-medium">{artifact.name}</span>
      <span className="text-muted-foreground">{artifact.size}</span>
    </button>
  );
}
