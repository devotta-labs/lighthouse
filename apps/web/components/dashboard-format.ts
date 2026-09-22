import type { Doc } from "@workspace/backend/convex/_generated/dataModel";

import { formatDuration } from "@/lib/format-duration";

export const formatDateTime = (value: number): string =>
  new Date(value).toLocaleString("en-GB", {
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
  });

export const formatDate = (value: string): string =>
  new Date(value).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

export const runDuration = (
  run: Pick<Doc<"triageRuns">, "finishedAt" | "startedAt">,
  now: number
): string | null => {
  if (run.startedAt === undefined) {
    return null;
  }

  return formatDuration((run.finishedAt ?? now) - run.startedAt);
};

export const FEEDBACK_CATEGORY_LABELS: Record<
  Doc<"harnessFeedback">["category"],
  string
> = {
  environment: "Environment",
  instructions: "Instructions",
  tooling: "Tooling",
};
