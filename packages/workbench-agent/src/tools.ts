import nodePath from "node:path";

import {
  WORKBENCH_LIMITS,
  WORKBENCH_MAX_SHARED_PORTS,
} from "@workspace/backend/workbench";
import type { Experimental_SandboxSession } from "ai";
import { tool } from "ai";
import { z } from "zod";

const { posix } = nodePath;

export interface WorkbenchArtifact {
  data: Uint8Array;
  displayName: string;
  fileName: string;
  fileType: string;
}

export interface WorkbenchSharedInstance {
  expiresAt: number;
  port: number;
  url: string;
}

export interface WorkbenchRunSink {
  shareInstance: (input: { port: number }) => Promise<WorkbenchSharedInstance>;
  unshareInstance: (input: { port: number }) => Promise<void>;
  uploadArtifact: (artifact: WorkbenchArtifact) => Promise<string>;
}

const MIME_TYPES = new Map(
  Object.entries({
    csv: "text/csv",
    gif: "image/gif",
    html: "text/html",
    jpeg: "image/jpeg",
    jpg: "image/jpeg",
    json: "application/json",
    log: "text/plain",
    md: "text/markdown",
    mp4: "video/mp4",
    pdf: "application/pdf",
    png: "image/png",
    txt: "text/plain",
    webm: "video/webm",
  })
);

export const WORKBENCH_ARTIFACT_DIRECTORY = "/vercel/sandbox/workbench-output";

export const isWorkbenchArtifactPath = (path: string): boolean =>
  posix.normalize(path).startsWith(`${WORKBENCH_ARTIFACT_DIRECTORY}/`);

const fileTypeFor = (fileName: string): string => {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";

  return MIME_TYPES.get(extension) ?? "application/octet-stream";
};

const readArtifact = async (
  sandbox: Experimental_SandboxSession,
  path: string
): Promise<Uint8Array> => {
  const normalized = posix.normalize(path);

  if (!isWorkbenchArtifactPath(normalized)) {
    throw new Error(
      `Artifacts must be written below ${WORKBENCH_ARTIFACT_DIRECTORY}`
    );
  }

  const resolved = await sandbox.run({
    command: 'realpath -- "$ARTIFACT_PATH"',
    env: { ARTIFACT_PATH: normalized },
  });

  const realPath = resolved.stdout.trim();

  if (
    resolved.exitCode !== 0 ||
    !realPath.startsWith(`${WORKBENCH_ARTIFACT_DIRECTORY}/`)
  ) {
    throw new Error("Artifact path escapes the Workbench output directory");
  }

  const data = await sandbox.readBinaryFile({ path: realPath });

  if (!data || data.length === 0) {
    throw new Error(`Artifact file not found or empty: ${path}`);
  }

  if (data.length > WORKBENCH_LIMITS.attachmentBytes) {
    throw new Error(
      `Artifact exceeds ${WORKBENCH_LIMITS.attachmentBytes} bytes`
    );
  }

  return data;
};

const DHIS2_WEB_PORT = 8080;

const sharePortSchema = z.object({
  port: z
    .number()
    .int()
    .min(1)
    .max(65_535)
    .optional()
    .describe(
      `Sandbox port to expose. Defaults to ${DHIS2_WEB_PORT} (the DHIS2 web app).`
    ),
});

export const createWorkbenchTools = (sink: WorkbenchRunSink) => ({
  share_instance: tool({
    description: `Give the member a public URL for a service running in this sandbox. Call this only when the member explicitly asks to open or try the running app themselves — never expose ports proactively. The URL is reachable by anyone who has it until the sandbox stops or the share expires. Up to ${WORKBENCH_MAX_SHARED_PORTS} ports can be shared at once; unshare ones that are no longer needed. Verify the service responds locally first.`,
    execute: async ({ port }, { experimental_sandbox }) => {
      if (!experimental_sandbox) {
        throw new Error("share_instance requires an active sandbox session");
      }

      return await sink.shareInstance({ port: port ?? DHIS2_WEB_PORT });
    },
    inputSchema: sharePortSchema,
  }),
  unshare_instance: tool({
    description:
      "Revoke a port that was previously shared with share_instance. Its public URL stops working immediately.",
    execute: async ({ port }, { experimental_sandbox }) => {
      if (!experimental_sandbox) {
        throw new Error("unshare_instance requires an active sandbox session");
      }

      await sink.unshareInstance({ port: port ?? DHIS2_WEB_PORT });

      return { unshared: true };
    },
    inputSchema: sharePortSchema,
  }),
  upload_artifact: tool({
    description: `Upload a useful result file from ${WORKBENCH_ARTIFACT_DIRECTORY}. Use one artifact per result and give it a short human-readable name.`,
    execute: async ({ displayName, path }, { experimental_sandbox }) => {
      if (!experimental_sandbox) {
        throw new Error("upload_artifact requires an active sandbox session");
      }

      const fileName = path.split("/").pop() ?? path;

      const artifactId = await sink.uploadArtifact({
        data: await readArtifact(experimental_sandbox, path),
        displayName,
        fileName,
        fileType: fileTypeFor(fileName),
      });

      return { artifactId, uploaded: true };
    },
    inputSchema: z.object({
      displayName: z.string().min(1),
      path: z
        .string()
        .min(1)
        .refine((value) => isWorkbenchArtifactPath(value), {
          message: `Path must be below ${WORKBENCH_ARTIFACT_DIRECTORY}`,
        }),
    }),
  }),
});
