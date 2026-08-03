import type { TriageUIMessage } from "@workspace/triage-agent"

export function latestActivityAt(messages: TriageUIMessage[]): number | null {
  let latest: number | null = null
  for (const message of messages) {
    for (const part of message.parts) {
      if (part.type !== "data-activity") continue
      if (latest === null || part.data.at > latest) latest = part.data.at
    }
  }
  return latest
}
