import { z } from "zod";

const optionalText = z.string().optional().catch(undefined);
const toolPartSchema = z.object({
  type: optionalText,
  tool: optionalText,
  toolName: optionalText,
  input: z
    .object({
      command: optionalText,
      skill: optionalText,
      file_path: optionalText,
      path: optionalText,
    })
    .optional()
    .catch(undefined),
  output: z
    .object({ stdout: optionalText, output: optionalText })
    .optional()
    .catch(undefined),
});
const entrySchema = toolPartSchema.extend({
  parts: z.array(z.unknown()).optional().catch(undefined),
});

type ToolCall = z.infer<typeof toolPartSchema> & { name: string };

// Historical logs contain legacy tool-call entries and AI SDK message parts.
// Parse the fields used for grading here; unrelated messages are ignored.
export function parseToolCalls(transcript: readonly unknown[]): ToolCall[] {
  const calls: ToolCall[] = [];
  for (const rawEntry of transcript) {
    const entry = entrySchema.safeParse(rawEntry);
    if (!entry.success) {
      continue;
    }
    const parts =
      entry.data.type === "tool-call"
        ? [entry.data, ...(entry.data.parts ?? [])]
        : (entry.data.parts ?? []);
    for (const rawPart of parts) {
      const parsed = toolPartSchema.safeParse(rawPart);
      if (!parsed.success) {
        continue;
      }
      const part = parsed.data;
      const name =
        part.tool ??
        part.toolName ??
        (part.type?.startsWith("tool-")
          ? part.type.slice("tool-".length)
          : undefined);
      if (name) {
        calls.push({ ...part, name });
      }
    }
  }
  return calls;
}
