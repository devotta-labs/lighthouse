"use client";

import {
  ArrowUpIcon,
  CaretDownIcon,
  DatabaseIcon,
  PaperclipIcon,
  PlusIcon,
  XIcon,
} from "@phosphor-icons/react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { isTRPCClientError } from "@trpc/client";
import { executionHarnessProviderSchema } from "@workspace/backend/triage-schemas";
import { storageUploadResponseSchema } from "@workspace/backend/validation";
import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Textarea } from "@workspace/ui/components/textarea";
import { useRouter } from "next/navigation";
import type { FormEvent, KeyboardEvent } from "react";
import { useRef, useState } from "react";
import { toast } from "sonner";

import { HarnessIcon } from "@/components/harness-icon";
import { HARNESS_LABELS } from "@/components/harness-labels";
import type { HarnessAvailability } from "@/components/harness-options";
import { firstAvailableHarness } from "@/components/harness-options";
import { authClient } from "@/lib/auth-client";
import { useTRPC, useTRPCClient } from "@/lib/trpc/client";
import type { RouterInputs, RouterOutputs } from "@/lib/trpc/types";
import { createWorkflowCapability } from "@/lib/workbench/capability";

/* eslint-disable no-await-in-loop -- Stream reads, polling, and state transitions must complete in order before the next iteration. */

export interface WorkbenchDatabase {
  id: string;
  name: string;
}

const DEFAULT_HARNESS_AVAILABILITY: HarnessAvailability = {
  "claude-code": true,
};

const NO_DATABASE_VALUE = "none";

const OPTIMISTIC_ID_PREFIX = "optimistic:";

const optimisticId = (): string =>
  `${OPTIMISTIC_ID_PREFIX}${crypto.randomUUID()}`;

const isHarnessDisabledError = (cause: unknown): boolean =>
  isTRPCClientError(cause) && cause.data?.appCode === "harness_disabled";

type RunList = RouterOutputs["workbenchRuns"]["list"];

type RunData = RouterOutputs["workbenchRuns"]["get"];

type CreateRunInput = RouterInputs["workbenchRuns"]["create"];

type EnqueueTurnInput = RouterInputs["workbenchRuns"]["enqueue"];

const uploadAttachments = async (
  files: readonly File[],
  generateUploadUrl: (input: {
    contentType: string;
    fileName: string;
    size: number;
  }) => Promise<{
    uploadId: string;
    uploadUrl: string;
  }>,
  finalizeUpload: (input: {
    storageId: string;
    uploadId: string;
  }) => Promise<{ uploadId: string }>
) =>
  await Promise.all(
    files.map(async (file) => {
      const contentType = file.type || "application/octet-stream";

      const { uploadId, uploadUrl } = await generateUploadUrl({
        contentType,
        fileName: file.name,
        size: file.size,
      });

      const response = await fetch(uploadUrl, {
        body: file,
        headers: { "Content-Type": contentType },
        method: "POST",
      });

      if (!response.ok) {
        throw new Error(`Uploading ${file.name} failed`);
      }

      const { storageId } = storageUploadResponseSchema.parse(
        await response.json()
      );

      return await finalizeUpload({ storageId, uploadId });
    })
  );

const withOptimisticRun = (
  list: RunList | undefined,
  args: CreateRunInput,
  databaseName: string | undefined,
  userName: string,
  userId: string
): RunList | undefined => {
  if (list === undefined) {
    return list;
  }

  return {
    ...list,
    runs: [
      {
        createdAt: Date.now(),
        databaseId: args.databaseId,
        databaseName,
        harness: args.harness,
        id: optimisticId(),
        lastTurnFinishedAt: undefined,
        name: undefined,
        prompt: args.prompt,
        sharedInstances: [],
        startedByName: userName,
        startedByUserId: userId,
        status: "queued",
      },
      ...list.runs,
    ],
  };
};

const withOptimisticTurn = (
  data: RunData | undefined,
  args: EnqueueTurnInput
): RunData | undefined => {
  if (data === undefined || data === null) {
    return data;
  }

  const now = Date.now();

  return {
    ...data,
    turns: [
      ...data.turns,
      {
        attachments: [],
        createdAt: now,
        error: undefined,
        finalResponse: undefined,
        finishedAt: undefined,
        hasTranscript: false,
        id: optimisticId(),
        index: (data.turns.at(-1)?.index ?? 0) + 1,
        prompt: args.prompt,
        runId: args.runId,
        startedAt: now,
        status: "queued",
        workflowRunId: undefined,
      },
    ],
  };
};

const useWorkbenchComposer = ({
  databases,
  runId,
  disabled = false,
  harnessAvailability = DEFAULT_HARNESS_AVAILABILITY,
}: {
  databases?: readonly WorkbenchDatabase[];
  runId?: string;
  disabled?: boolean;
  harnessAvailability?: HarnessAvailability;
}) => {
  const router = useRouter();
  const trpc = useTRPC();
  const trpcClient = useTRPCClient();
  const queryClient = useQueryClient();
  const { data: session } = authClient.useSession();

  const { mutateAsync: generateUploadUrl } = useMutation(
    trpc.workbenchRuns.generateAttachmentUploadUrl.mutationOptions()
  );

  const { mutateAsync: finalizeUpload } = useMutation(
    trpc.workbenchRuns.finalizeAttachmentUpload.mutationOptions()
  );

  const [databaseId, setDatabaseId] = useState<string | undefined>();

  const selectedDatabase = databases?.find(
    (database) => database.id === databaseId
  );

  const { mutateAsync: createRun } = useMutation(
    trpc.workbenchRuns.create.mutationOptions({
      onMutate: async (args) => {
        const listKey = trpc.workbenchRuns.list.queryKey();
        await queryClient.cancelQueries({ queryKey: listKey });
        queryClient.setQueryData(listKey, (list) =>
          withOptimisticRun(
            list,
            args,
            selectedDatabase?.name,
            session?.user.name ?? "You",
            session?.user.id ?? ""
          )
        );
      },
    })
  );

  const { mutateAsync: enqueueTurn } = useMutation(
    trpc.workbenchRuns.enqueue.mutationOptions({
      onMutate: async (args) => {
        const runKey = trpc.workbenchRuns.get.queryKey({ runId: args.runId });
        await queryClient.cancelQueries({ queryKey: runKey });
        queryClient.setQueryData(runKey, (data) =>
          withOptimisticTurn(data, args)
        );
      },
    })
  );

  const { mutateAsync: failTurn } = useMutation(
    trpc.workbenchRuns.failTurn.mutationOptions()
  );

  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const draftVersion = useRef(0);

  const markDraftDirty = () => {
    draftVersion.current += 1;
  };

  const [harness, setHarness] = useState<ExecutionHarnessProvider>(() =>
    firstAvailableHarness(harnessAvailability)
  );

  const canSubmit =
    !(disabled || pending) &&
    text.trim().length > 0 &&
    (runId !== undefined || harnessAvailability[harness] === true);

  const launchTurn = async (
    launchedRunId: string,
    turnId: string,
    workflowToken: string
  ): Promise<void> => {
    const request = async () => {
      const response = await fetch(
        `/api/workbench/runs/${launchedRunId}/turns`,
        {
          body: JSON.stringify({ turnId, workflowToken }),
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          method: "POST",
        }
      );

      return response.ok;
    };

    for (let attempt = 0; attempt < 2; attempt += 1) {
      if (
        await (async () => {
          try {
            return await request();
          } catch {
            return false;
          }
        })()
      ) {
        await queryClient.invalidateQueries();

        return;
      }

      // eslint-disable-next-line promise/avoid-new -- The browser timer exposes no promise API.
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 500);
      });
    }

    const state = await (async () => {
      try {
        return await trpcClient.workbenchRuns.turnLaunchState.query({
          turnId,
          workflowToken,
        });
      } catch {
        return null;
      }
    })();

    if (state === null || state.workflowRunId || state.status !== "queued") {
      return;
    }

    const next = await createWorkflowCapability();

    const failure = await (async () => {
      try {
        return await failTurn({
          error: "Could not launch the Workbench turn",
          nextWorkflowCapabilityHash: next.hash,
          nextWorkflowCapabilityToken: next.token,
          turnId,
          workflowToken,
        });
      } catch {
        return null;
      }
    })();

    if (failure?.nextTurnId && failure.nextWorkflowToken) {
      try {
        await fetch(`/api/workbench/runs/${launchedRunId}/turns`, {
          body: JSON.stringify({
            turnId: failure.nextTurnId,
            workflowToken: failure.nextWorkflowToken,
          }),
          headers: { "Content-Type": "application/json" },
          keepalive: true,
          method: "POST",
        });
      } catch {
        // Cleanup is best effort; the caller handles the primary failure.
      }
    }

    toast.error("Could not start the Workbench turn", {
      description: "The turn could not be launched. Try sending it again.",
    });
  };

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();

    if (!canSubmit) {
      return;
    }

    const prompt = text.trim();
    const submittedFiles = files;
    const submittedDraft = draftVersion.current;
    setText("");
    setFiles([]);
    setPending(true);

    try {
      const uploads = await uploadAttachments(
        submittedFiles,
        generateUploadUrl,
        finalizeUpload
      );

      const attachmentUploadIds =
        uploads.length > 0
          ? uploads.map(({ uploadId }) => uploadId)
          : undefined;

      const capability = await createWorkflowCapability();

      if (runId) {
        const { startedTurnId } = await enqueueTurn({
          attachmentUploadIds,
          prompt,
          runId,
          workflowCapabilityHash: capability.hash,
          workflowCapabilityToken: capability.token,
        });

        if (startedTurnId) {
          (async () => {
            try {
              return await launchTurn(runId, startedTurnId, capability.token);
            } catch {
              // Cleanup is best effort; the caller handles the primary failure.
            }
          })();
        }
      } else {
        const { runId: createdRunId, turnId } = await createRun({
          attachmentUploadIds,
          databaseId: selectedDatabase?.id,
          harness,
          prompt,
          workflowCapabilityHash: capability.hash,
          workflowCapabilityToken: capability.token,
        });

        router.push(`/workbench/runs/${createdRunId}`);
        (async () => {
          try {
            return await launchTurn(createdRunId, turnId, capability.token);
          } catch {
            // Cleanup is best effort; the caller handles the primary failure.
          }
        })();
      }
    } catch (error) {
      const draftUntouched = draftVersion.current === submittedDraft;

      if (draftUntouched) {
        setText(prompt);
        setFiles(submittedFiles);
      }

      const action = draftUntouched
        ? undefined
        : {
            label: "Restore draft",
            onClick: () => {
              setText(prompt);
              setFiles(submittedFiles);
            },
          };

      if (isHarnessDisabledError(error)) {
        toast.error("Harness disabled", {
          action,
          description:
            "This run’s harness has been disabled. Start a new run with another harness.",
        });

        return;
      }

      toast.error("Could not submit Workbench turn", {
        action,
        description: String(error),
      });
    } finally {
      setPending(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault();
      (async () => {
        try {
          return await submit();
        } catch {
          // Cleanup is best effort; the caller handles the primary failure.
        }
      })();
    }
  };

  return {
    databases,
    runId,
    disabled,
    harnessAvailability,
    databaseId,
    setDatabaseId,
    selectedDatabase,
    fileInput,
    text,
    setText,
    files,
    setFiles,
    markDraftDirty,
    harness,
    setHarness,
    canSubmit,
    submit,
    handleKeyDown,
  };
};

export const WorkbenchComposer = (
  props: Parameters<typeof useWorkbenchComposer>[0]
) => {
  const {
    databases,
    runId,
    disabled,
    harnessAvailability,
    databaseId,
    setDatabaseId,
    selectedDatabase,
    fileInput,
    text,
    setText,
    files,
    setFiles,
    markDraftDirty,
    harness,
    setHarness,
    canSubmit,
    submit,
    handleKeyDown,
  } = useWorkbenchComposer(props);

  return (
    <form
      className="bg-background min-w-0 overflow-hidden border shadow-sm"
      onSubmit={submit}
    >
      {!runId && databases && databases.length > 0 && (
        <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  className="text-muted-foreground hover:bg-accent hover:text-foreground inline-flex h-11 max-w-full min-w-0 items-center gap-1 px-1.5 text-xs font-medium md:h-6"
                  type="button"
                >
                  <DatabaseIcon className="size-3.5 shrink-0" />
                  <span className="truncate">
                    {selectedDatabase?.name ?? "Add database"}
                  </span>
                  <CaretDownIcon className="size-3 shrink-0 opacity-60" />
                </button>
              }
            />
            <DropdownMenuContent
              align="start"
              className="w-64 max-w-[calc(100vw-2rem)] min-w-0 [&_[role=menuitemradio]]:min-h-11 md:[&_[role=menuitemradio]]:min-h-0"
            >
              <DropdownMenuRadioGroup
                onValueChange={(value) => {
                  if (value === NO_DATABASE_VALUE) {
                    setDatabaseId(undefined);

                    return;
                  }

                  const next = databases?.find(
                    (database) => database.id === value
                  );

                  if (!next) {
                    return;
                  }

                  setDatabaseId(next.id);
                }}
                value={databaseId ?? NO_DATABASE_VALUE}
              >
                <DropdownMenuRadioItem closeOnClick value={NO_DATABASE_VALUE}>
                  No database
                </DropdownMenuRadioItem>
                {databases?.map((database) => (
                  <DropdownMenuRadioItem
                    closeOnClick
                    key={database.id}
                    value={database.id}
                  >
                    <span className="min-w-0 wrap-anywhere">
                      {database.name}
                    </span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {files.length > 0 && (
        <div className="flex max-h-28 flex-wrap gap-2 overflow-y-auto px-3 pt-3">
          {files.map((file, index) => (
            <span
              className="inline-flex max-w-full min-w-0 items-center gap-1.5 border px-2 py-1 text-xs"
              key={`${file.name}-${file.lastModified}`}
            >
              <PaperclipIcon className="shrink-0" />
              <span className="max-w-40 min-w-0 truncate">{file.name}</span>
              <button
                aria-label={`Remove ${file.name}`}
                className="flex size-11 shrink-0 items-center justify-center md:size-5"
                onClick={() => {
                  markDraftDirty();
                  setFiles((current) =>
                    current.filter((_, candidate) => candidate !== index)
                  );
                }}
                type="button"
              >
                <XIcon />
              </button>
            </span>
          ))}
        </div>
      )}
      <Textarea
        aria-label="Workbench prompt"
        appearance="composer"
        className="max-h-[min(30dvh,12rem)] min-h-20 resize-none overflow-y-auto"
        disabled={disabled}
        onChange={(event) => {
          markDraftDirty();
          setText(event.currentTarget.value);
        }}
        onKeyDown={handleKeyDown}
        placeholder="Describe the task…"
        value={text}
      />
      <div className="flex items-center justify-between px-2 pb-2">
        <input
          className="hidden"
          multiple
          onChange={(event) => {
            const input = event.currentTarget;
            const selected = [...(input.files ?? [])];

            if (selected.length > 0) {
              markDraftDirty();
              setFiles((current) =>
                [...current, ...selected].slice(
                  0,
                  WORKBENCH_LIMITS.attachmentsPerTurn
                )
              );
            }

            input.value = "";
          }}
          ref={fileInput}
          type="file"
        />
        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={disabled}
            render={
              <Button
                aria-label="Add attachments"
                className="size-11 md:size-8"
                size="icon"
                type="button"
                variant="ghost"
              >
                <PlusIcon weight="bold" />
              </Button>
            }
          />
          <DropdownMenuContent align="start" className="min-w-40" side="top">
            <DropdownMenuItem
              className="min-h-11 md:min-h-0"
              closeOnClick
              onClick={() => fileInput.current?.click()}
            >
              <PaperclipIcon />
              Add files
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        <div className="flex items-center gap-1.5">
          {!runId && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button
                    className="h-11 md:h-7"
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <HarnessIcon className="size-4" provider={harness} />
                    {HARNESS_LABELS[harness]}
                    <CaretDownIcon />
                  </Button>
                }
              />
              <DropdownMenuContent
                align="end"
                className="[&_[role=menuitemradio]]:min-h-11 md:[&_[role=menuitemradio]]:min-h-0"
              >
                <DropdownMenuRadioGroup
                  onValueChange={(value) =>
                    setHarness(executionHarnessProviderSchema.parse(value))
                  }
                  value={harness}
                >
                  <DropdownMenuRadioItem
                    closeOnClick
                    disabled={!harnessAvailability["claude-code"]}
                    value="claude-code"
                  >
                    <HarnessIcon className="size-4" provider="claude-code" />
                    {HARNESS_LABELS["claude-code"]}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem
                    closeOnClick
                    disabled={!harnessAvailability.codex}
                    value="codex"
                  >
                    <HarnessIcon className="size-4" provider="codex" />
                    {HARNESS_LABELS.codex}
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            disabled={!canSubmit}
            aria-label={runId ? "Send follow-up" : "Start run"}
            className="size-11 md:size-8"
            size="icon"
            type="submit"
          >
            <ArrowUpIcon weight="bold" />
          </Button>
        </div>
      </div>
    </form>
  );
};
