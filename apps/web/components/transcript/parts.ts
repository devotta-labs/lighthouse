import type {
  TriageUIMessage,
  TriageUITools,
  VerifierUITools,
} from "@workspace/triage-agent";
import type { DynamicToolUIPart, ToolUIPart } from "ai";
import { isToolUIPart } from "ai";

type Part = TriageUIMessage["parts"][number];

export type TriageToolPart =
  | ToolUIPart<TriageUITools & VerifierUITools>
  | DynamicToolUIPart;

export type ToolPartType = TriageToolPart["type"];

type ToolPartState = TriageToolPart["state"];

export type ShellToolPart = Extract<
  TriageToolPart,
  { type: "tool-bash" | "tool-Monitor" }
>;

export type ActivityItem =
  | { kind: "tool"; key: string; part: TriageToolPart }
  | { kind: "reasoning"; key: string; text: string };

type Segment =
  | { kind: "text"; key: string; text: string }
  | { kind: "activity"; key: string; items: ActivityItem[] };

const PENDING_TOOL_STATES = new Set<ToolPartState>([
  "input-streaming",
  "input-available",
  "approval-requested",
]);

export const isPendingTool = (part: TriageToolPart) =>
  PENDING_TOOL_STATES.has(part.state);

export const isFailedTool = (part: TriageToolPart): boolean =>
  part.state === "output-error" || part.state === "output-denied";

export const isShellPart = (part: TriageToolPart): part is ShellToolPart =>
  part.type === "tool-bash" || part.type === "tool-Monitor";

const resolveToolParts = (parts: Part[]): Map<string, TriageToolPart> => {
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
};

export const segmentParts = (messageId: string, parts: Part[]): Segment[] => {
  const segments: Segment[] = [];
  const resolved = resolveToolParts(parts);
  const seenToolCallIds = new Set<string>();

  for (const [index, part] of parts.entries()) {
    const key = `${messageId}-${index}`;

    if (part.type === "text") {
      if (part.text.trim().length === 0) {
        continue;
      }

      segments.push({ key, kind: "text", text: part.text });
      continue;
    }

    let item: ActivityItem | null = null;

    if (part.type === "reasoning") {
      if (part.text.trim().length > 0) {
        item = { key, kind: "reasoning", text: part.text };
      }
    } else if (isToolUIPart(part)) {
      if (seenToolCallIds.has(part.toolCallId)) {
        continue;
      }

      seenToolCallIds.add(part.toolCallId);
      item = { key, kind: "tool", part: resolved.get(part.toolCallId) ?? part };
    }

    if (!item) {
      continue;
    }

    const last = segments.at(-1);

    if (last?.kind === "activity") {
      last.items.push(item);
    } else {
      segments.push({ items: [item], key, kind: "activity" });
    }
  }

  return segments;
};

export const findFinalResponse = (messages: TriageUIMessage[]) => {
  for (
    let messageIndex = messages.length - 1;
    messageIndex >= 0;
    messageIndex -= 1
  ) {
    const message = messages[messageIndex];

    if (!message || message.role === "user") {
      continue;
    }

    for (let index = message.parts.length - 1; index >= 0; index -= 1) {
      const part = message.parts[index];

      if (part?.type === "text" && part.text.trim().length > 0) {
        return {
          key: `${message.id}-${index}`,
          kind: "text" as const,
          text: part.text,
        };
      }
    }
  }

  return null;
};
