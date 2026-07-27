import type { Id } from "@workspace/backend/convex/_generated/dataModel"
import {
  createConvexClient,
  createConvexRunSink,
  type TriageRunSink,
} from "@workspace/triage-agent"

const DEFAULT_CONVEX_URL = "http://127.0.0.1:3210"

export function triageConvexClient() {
  return createConvexClient(process.env.CONVEX_URL ?? DEFAULT_CONVEX_URL)
}

export function triageRunId(convexRunId: string): Id<"triageRuns"> {
  return convexRunId as Id<"triageRuns">
}

export function triageRunSink(convexRunId: string): TriageRunSink {
  return createConvexRunSink(triageConvexClient(), triageRunId(convexRunId))
}
