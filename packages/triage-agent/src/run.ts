import { createTriageAgent } from "./agent.ts"
import type { TriageRunSink } from "./tools.ts"
import { createTriageTools } from "./tools.ts"

export type TriageStreamPart =
  | { type: "text-delta"; text: string }
  | { type: "tool-call"; tool: string; input: unknown }
  | { type: "tool-error"; tool: string; error: string }
  | { type: "error"; error: string }
  | { type: "final-text"; text: string }

export async function runTriageAgent({
  oauthToken,
  sink,
  prompt,
  effortLevel = "medium",
  onPart,
}: {
  oauthToken: string
  sink: TriageRunSink
  prompt: string
  effortLevel?: "low" | "medium" | "high"
  onPart?: (part: TriageStreamPart) => void
}): Promise<void> {
  const agent = createTriageAgent({
    oauthToken,
    tools: createTriageTools(sink),
    effortLevel,
  })

  const session = await agent.createSession()
  try {
    const stream = await agent.stream({ prompt, session })
    for await (const part of stream.fullStream) {
      if (part.type === "text-delta") {
        onPart?.({ type: "text-delta", text: part.text })
      } else if (part.type === "tool-call") {
        onPart?.({
          type: "tool-call",
          tool: part.toolName,
          input: part.input,
        })
      } else if (part.type === "tool-error") {
        onPart?.({
          type: "tool-error",
          tool: part.toolName,
          error: String(part.error),
        })
      } else if (part.type === "error") {
        onPart?.({ type: "error", error: String(part.error) })
      }
    }
    onPart?.({ type: "final-text", text: await stream.text })
  } catch (error) {
    await sink.reportFailure(String(error))
    throw error
  } finally {
    await session.destroy()
  }
}
