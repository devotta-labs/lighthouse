import nodePath from "node:path";

import type { HarnessAgentSandboxConfig } from "@ai-sdk/harness/agent";

const { posix } = nodePath;

type SandboxSession = Parameters<
  NonNullable<HarnessAgentSandboxConfig["onSession"]>
>[0]["session"];

export interface Dhis2Attachment {
  filename: string;
  mimeType: string;
  size: number;
  url: string;
}

export const ATTACHMENTS_DIR = "attachments";

const PROVISIONED_MARKER = ".provisioned";

export type PlannedAttachment = Dhis2Attachment & { path: string };

const sanitizeFilename = (filename: string): string => {
  const base = posix
    .basename(filename.replaceAll("\\", "/"))
    .replaceAll(/[^A-Za-z0-9._-]/gu, "_");

  return base.replace(/^\.+/u, "") || "attachment";
};

export const planAttachmentFiles = (
  attachments: readonly Dhis2Attachment[]
): PlannedAttachment[] => {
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
};

export const provisionAttachments = async ({
  session,
  sessionWorkDir,
  attachments,
  abortSignal,
}: {
  session: SandboxSession;
  sessionWorkDir: string;
  attachments: readonly Dhis2Attachment[];
  abortSignal?: AbortSignal;
}): Promise<void> => {
  if (attachments.length === 0) {
    return;
  }

  const markerPath = posix.join(
    sessionWorkDir,
    ATTACHMENTS_DIR,
    PROVISIONED_MARKER
  );

  const marker = await session.readTextFile({ abortSignal, path: markerPath });
  let provisioned = new Set<string>();

  if (marker) {
    try {
      const paths: unknown = JSON.parse(marker);

      if (Array.isArray(paths)) {
        provisioned = new Set(
          paths.filter((path): path is string => typeof path === "string")
        );
      }
    } catch {
      provisioned = new Set();
    }
  }

  const planned = planAttachmentFiles(attachments);

  const pending = planned.filter(
    (attachment) => !provisioned.has(attachment.path)
  );

  await Promise.all(
    pending.map(async (attachment) => {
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
    content: JSON.stringify([
      ...provisioned,
      ...pending.map((attachment) => attachment.path),
    ]),
    path: markerPath,
  });
};
