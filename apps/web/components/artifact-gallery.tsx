"use client";

import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import {
  ArtifactLightbox,
  ArtifactPreviewTile,
  downloadArtifact,
  isPreviewableArtifact,
  type RunArtifact,
} from "@/components/artifact-lightbox";

export function ArtifactGallery({
  artifacts,
  className,
}: {
  artifacts: RunArtifact[];
  className?: string;
}) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const previewableArtifacts = artifacts.filter(isPreviewableArtifact);

  return (
    <>
      <ScrollArea className={cn("w-full", className)} orientation="horizontal">
        <div className="flex w-max gap-2 pb-2.5">
          {artifacts.map((artifact) => {
            if (artifact.url === null) {
              return null;
            }
            const artifactUrl = artifact.url;
            const previewIndex = previewableArtifacts.findIndex(
              (entry) => entry._id === artifact._id
            );
            const previewableArtifact =
              previewIndex >= 0 ? previewableArtifacts[previewIndex] : null;
            return previewableArtifact ? (
              <ArtifactPreviewTile
                artifact={previewableArtifact}
                key={artifact._id}
                onOpen={() => setOpenIndex(previewIndex)}
              />
            ) : (
              <button
                aria-label={`Download ${artifact.displayName}`}
                className="flex size-24 shrink-0 flex-col items-center justify-center gap-2 rounded-md border px-2 transition-colors hover:bg-muted/40"
                key={artifact._id}
                onClick={() => {
                  void downloadArtifact({
                    fileName: artifact.fileName,
                    url: artifactUrl,
                  });
                }}
                title={artifact.displayName}
                type="button"
              >
                <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                  {artifact.displayName}
                </span>
              </button>
            );
          })}
        </div>
      </ScrollArea>
      <ArtifactLightbox
        artifacts={previewableArtifacts}
        index={openIndex}
        onClose={() => setOpenIndex(null)}
        onIndexChange={setOpenIndex}
      />
    </>
  );
}
