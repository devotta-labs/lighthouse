import { createUIMessageStreamResponse, type InferUIMessageChunk } from "ai"
import type { TriageUIMessage } from "@workspace/triage-agent"
import { getRun } from "workflow/api"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ runId: string }> }
) {
  const { runId } = await params
  const startIndexParam = new URL(request.url).searchParams.get("startIndex")
  const parsedStartIndex =
    startIndexParam === null ? Number.NaN : Number.parseInt(startIndexParam, 10)
  const startIndex = Number.isNaN(parsedStartIndex) ? 0 : parsedStartIndex

  const run = getRun(runId)
  if (!(await run.exists)) {
    return Response.json(
      { error: `Unknown workflow run: ${runId}` },
      { status: 404 }
    )
  }

  const readable = run.getReadable<InferUIMessageChunk<TriageUIMessage>>({
    startIndex,
  })
  const tailIndex = await readable.getTailIndex()

  return createUIMessageStreamResponse({
    stream: readable,
    headers: {
      "x-workflow-run-id": runId,
      "x-workflow-stream-tail-index": String(tailIndex),
    },
  })
}
