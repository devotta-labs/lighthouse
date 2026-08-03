import { posix } from "node:path";

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

export interface TriageAttachment {
  filename: string;
  mimeType: string;
  size: number;
  url: string;
}

export const ATTACHMENTS_DIR = "attachments";

const PROVISIONED_MARKER = ".provisioned";

export type PlannedAttachment = TriageAttachment & { path: string };

function sanitizeFilename(filename: string): string {
  const base = posix
    .basename(filename.replace(/\\/g, "/"))
    .replace(/[^A-Za-z0-9._-]/g, "_");
  return base.replace(/^\.+/, "") || "attachment";
}

export function planAttachmentFiles(
  attachments: readonly TriageAttachment[]
): PlannedAttachment[] {
  const used = new Set<string>();
  return attachments.map((attachment) => {
    const base = sanitizeFilename(attachment.filename);
    let name = base;
    for (let counter = 1; used.has(name); counter += 1) {
      name = `${counter}-${base}`;
    }
    used.add(name);
    return { ...attachment, path: posix.join(ATTACHMENTS_DIR, name) };
  });
}

export async function provisionAttachments({
  session,
  sessionWorkDir,
  attachments,
  abortSignal,
}: {
  session: SandboxSession;
  sessionWorkDir: string;
  attachments: readonly TriageAttachment[];
  abortSignal?: AbortSignal;
}): Promise<void> {
  if (attachments.length === 0) {
    return;
  }

  const markerPath = posix.join(
    sessionWorkDir,
    ATTACHMENTS_DIR,
    PROVISIONED_MARKER
  );
  const marker = await session.readTextFile({ abortSignal, path: markerPath });
  if (marker !== null && marker !== undefined) {
    return;
  }

  await Promise.all(
    planAttachmentFiles(attachments).map(async (attachment) => {
      const response = await fetch(attachment.url, { signal: abortSignal });
      if (!response.ok) {
        throw new Error(
          `Downloading attachment ${attachment.filename} failed: ${response.status}`
        );
      }
      await session.writeBinaryFile({
        abortSignal,
        content: new Uint8Array(await response.arrayBuffer()),
        path: posix.join(sessionWorkDir, attachment.path),
      });
    })
  );

  await session.writeTextFile({
    abortSignal,
    content: "",
    path: markerPath,
  });
}
