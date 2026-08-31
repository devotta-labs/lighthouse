import { type Experimental_SandboxSession, tool } from "ai";
import { z } from "zod";

export interface WorkbenchArtifact {
  data: Uint8Array;
  displayName: string;
  fileName: string;
  fileType: string;
}

export interface WorkbenchRunSink {
  uploadArtifact: (artifact: WorkbenchArtifact) => Promise<string>;
}

const MIME_TYPES: Record<string, string> = {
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
};

const fileTypeFor = (fileName: string): string => {
  const extension = fileName.split(".").pop()?.toLowerCase() ?? "";
  return MIME_TYPES[extension] ?? "application/octet-stream";
};

const readArtifact = async (
  sandbox: Experimental_SandboxSession,
  path: string
): Promise<Uint8Array> => {
  const data = await sandbox.readBinaryFile({ path });
  if (!data || data.length === 0) {
    throw new Error(`Artifact file not found or empty: ${path}`);
  }
  return data;
};

export const createWorkbenchTools = (sink: WorkbenchRunSink) => ({
  upload_artifact: tool({
    description:
      "Upload a useful result file from the sandbox to the Workbench run. Use one artifact per result and give it a short human-readable name.",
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
        .refine((value) => value.startsWith("/"), {
          message: "Path must be absolute",
        }),
    }),
  }),
});
