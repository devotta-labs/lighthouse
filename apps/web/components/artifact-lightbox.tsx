"use client";

import {
  ArrowSquareOutIcon,
  CaretDownIcon,
  CaretUpIcon,
  DownloadSimpleIcon,
  FileMdIcon,
  PlayIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@workspace/ui/components/button";
import { buttonVariants } from "@workspace/ui/components/button-variants";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
} from "@workspace/ui/components/dialog";
import { Response } from "@workspace/ui/components/response";
import { Skeleton } from "@workspace/ui/components/skeleton";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { useEffect } from "react";

import type { PreviewableArtifact } from "./artifact-utils";
import {
  downloadArtifact,
  isMarkdownArtifact,
  isVideoArtifact,
} from "./artifact-utils";

export const ArtifactPreviewTile = ({
  artifact,
  onOpen,
}: {
  artifact: PreviewableArtifact;
  onOpen: () => void;
}) => {
  const isMarkdown = isMarkdownArtifact(artifact);

  return (
    <button
      className="group bg-muted relative block size-24 shrink-0 cursor-pointer overflow-hidden rounded-md border text-left"
      onClick={onOpen}

      type="button"
    >
      {Boolean(isMarkdown) && (
        <span className="text-muted-foreground group-hover:text-foreground flex h-full w-full items-center justify-center transition-colors">
          <FileMdIcon className="size-9" weight="thin" />
        </span>
      )}
      {!isMarkdown && Boolean(isVideoArtifact(artifact)) && (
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
      )}
      {!isMarkdown && !isVideoArtifact(artifact) && (
        <img
          alt={artifact.displayName}
          className="h-full w-full object-cover transition-opacity group-hover:opacity-90"
          src={artifact.url}
        />
      )}
      <span
        className={cn(
          "absolute inset-x-0 bottom-0 truncate px-1.5 pt-4 pb-1 text-xs",
          isMarkdown
            ? "from-muted via-muted/90 text-muted-foreground bg-gradient-to-t to-transparent"
            : "bg-gradient-to-t from-black/70 to-transparent text-white"
        )}
      >
        {artifact.displayName}
      </span>
    </button>
  );
};

const MarkdownView = ({ artifact }: { artifact: PreviewableArtifact }) => {
  const { data: markdown, isError: failed } = useQuery({
    queryKey: ["artifact-markdown", artifact.url],
    queryFn: async ({ signal }) => {
      const response = await fetch(artifact.url, { signal });

      if (!response.ok) {
        throw new Error(`Preview failed with status ${response.status}`);
      }

      return await response.text();
    },
    retry: false,
  });

  if (failed) {
    return (
      <div
        className="text-muted-foreground flex h-full items-center justify-center p-8 text-center text-sm"
        role="alert"
      >
        This Markdown document could not be previewed. You can still open or
        download it.
      </div>
    );
  }

  if (markdown === undefined) {
    return (
      <div className="mx-auto w-full max-w-4xl space-y-4 p-6 sm:p-10">
        <Skeleton className="h-8 w-2/3" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-11/12" />
        <Skeleton className="h-4 w-4/5" />
        <Skeleton className="mt-8 h-28 w-full" />
      </div>
    );
  }

  return (
    <article
      className="mx-auto w-full max-w-4xl p-6 sm:p-10"
      data-markdown-preview
    >
      <Response mode="static">{markdown}</Response>
    </article>
  );
};

const ArtifactView = ({ artifact }: { artifact: PreviewableArtifact }) => {
  if (isMarkdownArtifact(artifact)) {
    return (
      <div className="bg-background h-full w-full overflow-y-auto">
        <MarkdownView artifact={artifact} />
      </div>
    );
  }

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
};

const SidebarRow = ({
  active,
  artifact,
  onSelect,
}: {
  active: boolean;
  artifact: PreviewableArtifact;
  onSelect: () => void;
}) => {
  const isMarkdown = isMarkdownArtifact(artifact);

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
            <span className="bg-muted relative size-9 shrink-0 overflow-hidden rounded border">
              {Boolean(isMarkdown) && (
                <span className="text-muted-foreground flex h-full w-full items-center justify-center">
                  <FileMdIcon className="size-5" weight="thin" />
                </span>
              )}
              {!isMarkdown && Boolean(isVideoArtifact(artifact)) && (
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
              )}
              {!isMarkdown && !isVideoArtifact(artifact) && (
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
};

const pillArrow =
  "flex size-6 items-center justify-center rounded-full transition-colors hover:bg-white/20 disabled:pointer-events-none disabled:opacity-30";

export const ArtifactLightbox = ({
  artifacts,
  index,
  onClose,
  onIndexChange,
}: {
  artifacts: PreviewableArtifact[];
  index: number | null;
  onClose: () => void;
  onIndexChange: (index: number) => void;
}) => {
  const current = index === null ? null : (artifacts[index] ?? null);
  const canPrev = index !== null && index > 0;
  const canNext = index !== null && index < artifacts.length - 1;
  const currentIsMarkdown = current !== null && isMarkdownArtifact(current);

  useEffect(() => {
    if (index === null) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      const isVideoTarget = event.target instanceof HTMLVideoElement;

      const goPrev =
        (event.key === "ArrowUp" && !currentIsMarkdown) ||
        (event.key === "ArrowLeft" && !isVideoTarget);

      const goNext =
        (event.key === "ArrowDown" && !currentIsMarkdown) ||
        (event.key === "ArrowRight" && !isVideoTarget);

      if (goPrev && index > 0) {
        event.preventDefault();
        onIndexChange(index - 1);
      }

      if (goNext && index < artifacts.length - 1) {
        event.preventDefault();
        onIndexChange(index + 1);
      }
    };

    window.addEventListener("keydown", onKeyDown, { capture: true });

    return () =>
      window.removeEventListener("keydown", onKeyDown, { capture: true });
  }, [artifacts.length, currentIsMarkdown, index, onIndexChange]);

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
        appearance="media"
        className="grid h-[85dvh] w-[calc(100%-2rem)] max-w-7xl grid-cols-1 grid-rows-[minmax(0,1fr)_auto] overflow-hidden sm:h-[85vh] sm:max-w-7xl sm:grid-cols-[1fr_260px] sm:grid-rows-[minmax(0,1fr)]"
        showCloseButton={false}
      >
        {current && index !== null && (
          <>
            <div
              className={cn(
                "relative flex min-w-0 items-center justify-center",
                currentIsMarkdown ? "bg-background" : "bg-media p-4 sm:p-6"
              )}
            >
              <ArtifactView artifact={current} />
              {artifacts.length > 1 && (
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
                  <span className="min-w-10 text-center text-xs select-none">
                    {index + 1} / {artifacts.length}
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
                  <DialogTitle appearance="truncate">
                    {current.displayName}
                  </DialogTitle>
                  <p className="text-muted-foreground mt-0.5 truncate font-mono text-xs">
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
                  {artifacts.map((artifact, artifactIndex) => (
                    <SidebarRow
                      active={artifactIndex === index}
                      artifact={artifact}
                      key={artifact._id}
                      onSelect={() => onIndexChange(artifactIndex)}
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
};
