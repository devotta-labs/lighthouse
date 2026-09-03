"use client";

import {
  ArrowUpIcon,
  CaretDownIcon,
  DatabaseIcon,
  PaperclipIcon,
  PlusIcon,
  StackIcon,
  XIcon,
} from "@phosphor-icons/react";
import {
  DHIS2_VERSIONS,
  type Dhis2VersionKey,
} from "@workspace/backend/constants";
import { api } from "@workspace/backend/convex/_generated/api";
import type { Id } from "@workspace/backend/convex/_generated/dataModel";
import { WORKBENCH_LIMITS } from "@workspace/backend/workbench";
import type { ExecutionHarnessProvider } from "@workspace/triage-agent";
import { Button } from "@workspace/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import { Textarea } from "@workspace/ui/components/textarea";
import { cn } from "@workspace/ui/lib/utils";
import { useMutation } from "convex/react";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { toast } from "sonner";

import { HARNESS_LABELS, HarnessIcon } from "@/components/harness-icon";

export interface WorkbenchDatabase {
  _id: Id<"databases">;
  baseVersion: string;
  name: string;
}

const lineForPatch = (patch: string): string =>
  patch.split(".").slice(0, 2).join(".");

const versionRank = (version: string): number => {
  if (version === "dev") {
    return Number.POSITIVE_INFINITY;
  }
  return Number(version.replace(".", ""));
};

const supportsVersion = (
  database: WorkbenchDatabase,
  version: string
): boolean =>
  versionRank(version) >= versionRank(lineForPatch(database.baseVersion));

const firstSupportedVersion = (
  database: WorkbenchDatabase | undefined
): Dhis2VersionKey =>
  DHIS2_VERSIONS.find(
    (candidate) => !database || supportsVersion(database, candidate.key)
  )?.key ?? DHIS2_VERSIONS[0].key;

const uploadAttachments = async (
  files: readonly File[],
  generateUploadUrl: (input: {
    contentType: string;
    fileName: string;
    size: number;
  }) => Promise<{
    uploadId: Id<"workbenchUploads">;
    uploadUrl: string;
  }>,
  finalizeUpload: (input: {
    storageId: Id<"_storage">;
    uploadId: Id<"workbenchUploads">;
  }) => Promise<{ uploadId: Id<"workbenchUploads"> }>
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
      const { storageId } = (await response.json()) as {
        storageId: Id<"_storage">;
      };
      return await finalizeUpload({ storageId, uploadId });
    })
  );

export function WorkbenchComposer({
  databases,
  runId,
  disabled = false,
  isCodexConfigured = false,
}: {
  databases?: readonly WorkbenchDatabase[];
  runId?: Id<"workbenchRuns">;
  disabled?: boolean;
  isCodexConfigured?: boolean;
}) {
  const router = useRouter();
  const generateUploadUrl = useMutation(
    api.workbenchRuns.generateAttachmentUploadUrl
  );
  const finalizeUpload = useMutation(
    api.workbenchRuns.finalizeAttachmentUpload
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [pending, setPending] = useState(false);
  const [harness, setHarness] = useState<ExecutionHarnessProvider>(() =>
    isCodexConfigured ? "codex" : "claude-code"
  );
  const [databaseId, setDatabaseId] = useState<Id<"databases"> | undefined>(
    databases?.[0]?._id
  );
  const [version, setVersion] = useState<Dhis2VersionKey>(() =>
    firstSupportedVersion(databases?.[0])
  );
  const selectedDatabase = databases?.find(
    (database) => database._id === databaseId
  );

  useEffect(() => {
    if (runId) {
      return;
    }
    const current = databases?.find((database) => database._id === databaseId);
    if (!current) {
      const first = databases?.[0];
      setDatabaseId(first?._id);
      setVersion(firstSupportedVersion(first));
      return;
    }
    if (!supportsVersion(current, version)) {
      setVersion(firstSupportedVersion(current));
    }
  }, [databaseId, databases, runId, version]);
  const canSubmit =
    !(disabled || pending) &&
    text.trim().length > 0 &&
    (runId !== undefined || selectedDatabase !== undefined);

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault();
    if (!canSubmit) {
      return;
    }
    setPending(true);
    try {
      const attachments = await uploadAttachments(
        files,
        generateUploadUrl,
        finalizeUpload
      );
      const endpoint = runId
        ? `/api/workbench/runs/${runId}/turns`
        : "/api/workbench/runs";
      const response = await fetch(endpoint, {
        body: JSON.stringify(
          runId
            ? { attachments, prompt: text.trim() }
            : {
                attachments,
                databaseId: selectedDatabase?._id,
                harness,
                prompt: text.trim(),
                version,
              }
        ),
        headers: { "Content-Type": "application/json" },
        method: "POST",
      });
      const result = (await response.json()) as {
        error?: string;
        ok?: boolean;
        runId?: string;
      };
      if (!(response.ok && result.ok)) {
        throw new Error(result.error ?? "Could not start the Workbench turn");
      }
      setText("");
      setFiles([]);
      if (!runId && result.runId) {
        router.push(`/workbench/runs/${result.runId}`);
      }
    } catch (error) {
      toast.error("Could not submit Workbench turn", {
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
      submit().catch(() => {});
    }
  };

  return (
    <form
      className="overflow-hidden border bg-background shadow-sm"
      onSubmit={submit}
    >
      {!runId && selectedDatabase && (
        <div className="flex items-center gap-1.5 border-b px-2 py-1.5">
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  className="inline-flex h-6 items-center gap-1 px-1.5 font-medium text-muted-foreground text-xs hover:bg-accent hover:text-foreground"
                  type="button"
                >
                  <StackIcon className="size-3.5" />
                  DHIS2 {version}
                  <CaretDownIcon className="size-3 opacity-60" />
                </button>
              }
            />
            <DropdownMenuContent align="start" className="min-w-44">
              <DropdownMenuRadioGroup
                onValueChange={(value) => setVersion(value as Dhis2VersionKey)}
                value={version}
              >
                {DHIS2_VERSIONS.map((candidate) => (
                  <DropdownMenuRadioItem
                    disabled={!supportsVersion(selectedDatabase, candidate.key)}
                    key={candidate.key}
                    value={candidate.key}
                  >
                    {candidate.label}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          <span aria-hidden className="h-4 w-px bg-border" />
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <button
                  className="inline-flex h-6 items-center gap-1 px-1.5 font-medium text-muted-foreground text-xs hover:bg-accent hover:text-foreground"
                  type="button"
                >
                  <DatabaseIcon className="size-3.5" />
                  {selectedDatabase.name}
                  <CaretDownIcon className="size-3 opacity-60" />
                </button>
              }
            />
            <DropdownMenuContent align="start" className="min-w-64">
              <DropdownMenuRadioGroup
                onValueChange={(value) => {
                  const next = databases?.find(
                    (database) => database._id === value
                  );
                  if (!next) {
                    return;
                  }
                  setDatabaseId(next._id);
                  setVersion(firstSupportedVersion(next));
                }}
                value={databaseId}
              >
                {databases?.map((database) => (
                  <DropdownMenuRadioItem
                    key={database._id}
                    value={database._id}
                  >
                    {database.name}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      )}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 px-3 pt-3">
          {files.map((file, index) => (
            <span
              className="inline-flex items-center gap-1.5 border px-2 py-1 text-xs"
              key={`${file.name}-${file.lastModified}`}
            >
              <PaperclipIcon />
              <span className="max-w-40 truncate">{file.name}</span>
              <button
                aria-label={`Remove ${file.name}`}
                onClick={() =>
                  setFiles((current) =>
                    current.filter((_, candidate) => candidate !== index)
                  )
                }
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
        className="min-h-20 resize-none border-0 text-sm shadow-none focus-visible:ring-0"
        disabled={disabled}
        onChange={(event) => setText(event.currentTarget.value)}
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
            const selected = Array.from(input.files ?? []);
            if (selected.length > 0) {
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
        <Button
          aria-label="Add attachments"
          disabled={disabled}
          onClick={() => fileInput.current?.click()}
          size="icon"
          type="button"
          variant="ghost"
        >
          <PlusIcon weight="bold" />
        </Button>
        <div className="flex items-center gap-1.5">
          {!runId && (
            <DropdownMenu>
              <DropdownMenuTrigger
                render={
                  <Button size="sm" type="button" variant="ghost">
                    <HarnessIcon className="size-4" provider={harness} />
                    {HARNESS_LABELS[harness]}
                    <CaretDownIcon />
                  </Button>
                }
              />
              <DropdownMenuContent align="end">
                <DropdownMenuRadioGroup
                  onValueChange={(value) =>
                    setHarness(value as ExecutionHarnessProvider)
                  }
                  value={harness}
                >
                  <DropdownMenuRadioItem value="claude-code">
                    <HarnessIcon className="size-4" provider="claude-code" />
                    {HARNESS_LABELS["claude-code"]}
                  </DropdownMenuRadioItem>
                  <DropdownMenuRadioItem
                    disabled={!isCodexConfigured}
                    value="codex"
                  >
                    <HarnessIcon className="size-4" provider="codex" />
                    {HARNESS_LABELS.codex}
                    {!isCodexConfigured && (
                      <span className="ml-auto text-muted-foreground text-xs">
                        Not configured
                      </span>
                    )}
                  </DropdownMenuRadioItem>
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
          <Button
            aria-disabled={!canSubmit}
            aria-label={runId ? "Send follow-up" : "Start run"}
            className={cn(!canSubmit && "pointer-events-none opacity-40")}
            size="icon"
            type="submit"
          >
            <ArrowUpIcon weight="bold" />
          </Button>
        </div>
      </div>
    </form>
  );
}
