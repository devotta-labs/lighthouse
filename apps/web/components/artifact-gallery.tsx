"use client";

import { FileIcon } from "@phosphor-icons/react";
import { ScrollArea } from "@workspace/ui/components/scroll-area";
import { cn } from "@workspace/ui/lib/utils";
import { useState } from "react";

import {
  ArtifactLightbox,
  ArtifactMediaTile,
  isMediaArtifact,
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
  const media = artifacts.filter(isMediaArtifact);

  return (
    <>
      <ScrollArea className={cn("w-full", className)} orientation="horizontal">
        <div className="flex w-max gap-2 pb-2.5">
          {artifacts.map((artifact) => {
            if (artifact.url === null) {
              return null;
            }
            const mediaIndex = media.findIndex(
              (entry) => entry._id === artifact._id
            );
            const mediaArtifact = mediaIndex >= 0 ? media[mediaIndex] : null;
            return mediaArtifact ? (
              <ArtifactMediaTile
                artifact={mediaArtifact}
                key={artifact._id}
                onOpen={() => setOpenIndex(mediaIndex)}
              />
            ) : (
              <a
                className="flex size-24 shrink-0 flex-col items-center justify-center gap-2 rounded-md border px-2 transition-colors hover:bg-muted/40"
                download={artifact.fileName}
                href={artifact.url}
                key={artifact._id}
                rel="noopener noreferrer"
                target="_blank"
                title={artifact.displayName}
              >
                <FileIcon className="size-6 shrink-0 text-muted-foreground" />
                <span className="w-full truncate text-center text-[10px] text-muted-foreground">
                  {artifact.displayName}
                </span>
              </a>
            );
          })}
        </div>
      </ScrollArea>
      <ArtifactLightbox
        index={openIndex}
        media={media}
        onClose={() => setOpenIndex(null)}
        onIndexChange={setOpenIndex}
      />
    </>
  );
}
