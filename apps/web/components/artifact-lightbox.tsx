"use client";

import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  CaretUpIcon,
  DownloadSimpleIcon,
  PlayIcon,
  XIcon,
} from "@phosphor-icons/react";
import type { Doc } from "@workspace/backend/convex/_generated/dataModel";
import { Button, buttonVariants } from "@workspace/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect } from "react";
import { toast } from "sonner";

export type RunArtifact = Doc<"artifacts"> & { url: string | null };
export type MediaArtifact = Doc<"artifacts"> & { url: string };

export const isMediaArtifact = (
  artifact: RunArtifact
): artifact is MediaArtifact =>
  artifact.url !== null &&
  (artifact.fileType.startsWith("image/") ||
    artifact.fileType.startsWith("video/"));

const isVideoArtifact = (artifact: MediaArtifact): boolean =>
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

export function ArtifactMediaTile({
  artifact,
  onOpen,
}: {
  artifact: MediaArtifact;
  onOpen: () => void;
}) {
  return (
    <button
      className="group relative block size-24 shrink-0 cursor-pointer overflow-hidden rounded-md border bg-muted text-left"
      onClick={onOpen}
      title={artifact.displayName}
      type="button"
    >
      {isVideoArtifact(artifact) ? (
        <>
          <video
            className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
            muted
            playsInline
            preload="metadata"
            src={artifact.url}
          />
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex size-8 items-center justify-center rounded-full bg-black/55 text-white transition-transform group-hover:scale-110">
              <PlayIcon className="size-3.5" weight="fill" />
            </span>
          </span>
        </>
      ) : (
        <img
          alt={artifact.displayName}
          className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
          src={artifact.url}
        />
      )}
      <span className="absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/70 to-transparent px-1.5 pt-4 pb-1 text-[10px] text-white">
        {artifact.displayName}
      </span>
    </button>
  );
}

function MediaView({ artifact }: { artifact: MediaArtifact }) {
  if (isVideoArtifact(artifact)) {
    return (
      <video
        className="max-h-full max-w-full"
        controls
        key={artifact._id}
        playsInline
        preload="metadata"
        src={artifact.url}
      />
    );
  }
  return (
    <img
      alt={artifact.displayName}
      className="max-h-full max-w-full object-contain"
      key={artifact._id}
      src={artifact.url}
    />
  );
}

function SidebarRow({
  active,
  artifact,
  onSelect,
}: {
  active: boolean;
  artifact: MediaArtifact;
  onSelect: () => void;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-xs transition-colors",
              active
                ? "bg-muted-foreground/15 font-medium"
                : "hover:bg-muted/50"
            )}
            onClick={onSelect}
            type="button"
          >
            <span className="relative size-9 shrink-0 overflow-hidden rounded border bg-muted">
              {isVideoArtifact(artifact) ? (
                <>
                  <video
                    className="h-full w-full object-cover"
                    muted
                    playsInline
                    preload="metadata"
                    src={artifact.url}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-white">
                    <PlayIcon className="size-3" weight="fill" />
                  </span>
                </>
              ) : (
                <img
                  alt=""
                  className="h-full w-full object-cover"
                  src={artifact.url}
                />
              )}
            </span>
            <span className="truncate">{artifact.displayName}</span>
          </button>
        }
      />
      <TooltipContent side="left">{artifact.displayName}</TooltipContent>
    </Tooltip>
  );
}

const pillArrow =
  "flex size-6 items-center justify-center rounded-full transition-colors hover:bg-white/20 disabled:pointer-events-none disabled:opacity-30";

export function ArtifactLightbox({
  media,
  index,
  onClose,
  onIndexChange,
}: {
  media: MediaArtifact[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) {
  const current = index === null ? null : (media[index] ?? null);
  const canPrev = index !== null && index > 0;
  const canNext = index !== null && index < media.length - 1;

  useEffect(() => {
    if (index === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      const isVideoTarget = event.target instanceof HTMLVideoElement;
      const goPrev =
        event.key === "ArrowUp" ||
        (event.key === "ArrowLeft" && !isVideoTarget);
      const goNext =
        event.key === "ArrowDown" ||
        (event.key === "ArrowRight" && !isVideoTarget);
      if (goPrev && index > 0) {
        event.preventDefault();
        onIndexChange(index - 1);
      }
      if (goNext && index < media.length - 1) {
        event.preventDefault();
        onIndexChange(index + 1);
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    return () =>
      window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [index, media.length, onIndexChange]);

  return (
    <Dialog
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      open={current !== null}
    >
      <DialogContent
        className="grid h-[85dvh] w-[calc(100%-2rem)] max-w-7xl grid-cols-1 grid-rows-[minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 sm:h-[85vh] sm:max-w-7xl sm:grid-cols-[1fr_260px] sm:grid-rows-[minmax(0,1fr)]"
        showCloseButton={false}
      >
        {current && index !== null && (
          <>
            <div className="relative flex min-w-0 items-center justify-center bg-neutral-950 p-4 sm:p-6">
              <MediaView artifact={current} />
              {media.length > 1 && (
                <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-white/10 px-1.5 py-1 text-white backdrop-blur">
                  <button
                    aria-label="Previous"
                    className={pillArrow}
                    disabled={!canPrev}
                    onClick={() => onIndexChange(index - 1)}
                    type="button"
                  >
                    <CaretUpIcon className="size-3.5" />
                  </button>
                  <span className="min-w-10 select-none text-center text-xs">
                    {index + 1} / {media.length}
                  </span>
                  <button
                    aria-label="Next"
                    className={pillArrow}
                    disabled={!canNext}
                    onClick={() => onIndexChange(index + 1)}
                    type="button"
                  >
                    <CaretDownIcon className="size-3.5" />
                  </button>
                </div>
              )}
            </div>
            <div className="flex min-h-0 flex-col">
              <div className="flex items-start justify-between gap-2 border-b px-4 py-3">
                <div className="min-w-0">
                  <DialogTitle className="truncate">
                    {current.displayName}
                  </DialogTitle>
                  <p className="mt-0.5 truncate font-mono text-[10px] text-muted-foreground">
                    {current.fileName}
                  </p>
                </div>
                <DialogClose
                  render={
                    <Button
                      className="-mt-1 -mr-2"
                      size="icon-sm"
                      variant="ghost"
                    />
                  }
                >
                  <XIcon />
                  <span className="sr-only">Close</span>
                </DialogClose>
              </div>
              <div className="hidden min-h-0 flex-1 space-y-0.5 overflow-y-auto p-2 sm:block">
                <TooltipProvider delay={700}>
                  {media.map((artifact, mediaIndex) => (
                    <SidebarRow
                      active={mediaIndex === index}
                      artifact={artifact}
                      key={artifact._id}
                      onSelect={() => onIndexChange(mediaIndex)}
                    />
                  ))}
                </TooltipProvider>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t p-3 sm:grid-cols-1">
                <a
                  className={cn(
                    buttonVariants({ size: "sm", variant: "outline" })
                  )}
                  href={current.url}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  <ArrowSquareOutIcon data-icon="inline-start" />
                  Open
                </a>
                <Button
                  onClick={() => {
                    void downloadArtifact(current);
                  }}
                  size="sm"
                  variant="outline"
                >
                  <DownloadSimpleIcon data-icon="inline-start" />
                  Download
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
