"use client";

import type { TriageUIMessage } from "@workspace/triage-agent";
import { useEffect, useRef, useState } from "react";
import { z } from "zod";

const snapshotMessageSchema = z.object({
  id: z.string(),
  parts: z.array(z.unknown()),
  role: z.enum(["assistant", "system", "user"]),
});
const snapshotSchema = z.array(snapshotMessageSchema);

type SnapshotTranscriptState =
  | { messages: null; status: "idle" | "loading" | "error" }
  | { messages: TriageUIMessage[]; status: "loaded" };

export function useSnapshotTranscript(
  url: string | null,
  enabled: boolean
): SnapshotTranscriptState {
  const fetchedUrl = useRef<string | null>(null);
  const [state, setState] = useState<SnapshotTranscriptState>({
    messages: null,
    status: "idle",
  });

  useEffect(() => {
    if (!(enabled && url) || fetchedUrl.current === url) {
      return;
    }
    fetchedUrl.current = url;
    setState({ messages: null, status: "loading" });
    fetch(url)
      .then(async (response) => {
        if (!response.ok) {
          throw new Error(
            `Transcript request failed with status ${response.status}`
          );
        }
        return snapshotSchema.parse(await response.json());
      })
      .then((messages) => {
        if (fetchedUrl.current === url) {
          setState({
            messages: messages as TriageUIMessage[],
            status: "loaded",
          });
        }
      })
      .catch(() => {
        if (fetchedUrl.current === url) {
          setState({ messages: null, status: "error" });
        }
      });
  }, [enabled, url]);

  return state;
}
