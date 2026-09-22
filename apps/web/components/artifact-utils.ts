import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { toast } from "sonner";

export type ArtifactMetadata = Pick<
  Doc<"artifacts">,
  "_creationTime" | "_id" | "displayName" | "fileName" | "fileType" | "runId"
>;

export type RunArtifact = ArtifactMetadata & { url: string | null };

export type PreviewableArtifact = ArtifactMetadata & { url: string };

export const MARKDOWN_FILE_PATTERN = /\.(?:md|markdown)$/iu;

export const isMarkdownArtifact = (
  artifact: Pick<Doc<"artifacts">, "fileName" | "fileType">
): boolean =>
  artifact.fileType === "text/markdown" ||
  artifact.fileType === "text/x-markdown" ||
  MARKDOWN_FILE_PATTERN.test(artifact.fileName);

export const isPreviewableArtifact = (
  artifact: RunArtifact
): artifact is PreviewableArtifact =>
  artifact.url !== null &&
  (artifact.fileType.startsWith("image/") ||
    artifact.fileType.startsWith("video/") ||
    isMarkdownArtifact(artifact));

export const isVideoArtifact = (artifact: PreviewableArtifact): boolean =>
  artifact.fileType.startsWith("video/");

export const downloadArtifact = async (artifact: {
  fileName: string;
  url: string;
}) => {
  try {
    const response = await fetch(artifact.url);

    if (!response.ok) {
      throw new Error(`Download failed with status ${response.status}`);
    }

    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = artifact.fileName;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  } catch {
    toast.error("Could not download artifact");
  }
};
