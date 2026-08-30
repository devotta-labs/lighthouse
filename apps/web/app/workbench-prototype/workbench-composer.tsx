"use client";

import {
  ArrowUpIcon,
  CaretDownIcon,
  DatabaseIcon,
  PlusIcon,
  StackIcon,
} from "@phosphor-icons/react";
import {
  PromptInput,
  PromptInputActionAddAttachments,
  PromptInputActionMenu,
  PromptInputActionMenuContent,
  PromptInputActionMenuTrigger,
  PromptInputAttachment,
  PromptInputAttachments,
  PromptInputBody,
  PromptInputFooter,
  PromptInputHeader,
  PromptInputSelect,
  PromptInputSelectContent,
  PromptInputSelectItem,
  PromptInputSelectTrigger,
  PromptInputSelectValue,
  PromptInputSubmit,
  PromptInputTextarea,
  PromptInputTools,
} from "@workspace/ui/components/ai-elements/prompt-input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@workspace/ui/components/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@workspace/ui/components/tooltip";
import { cn } from "@workspace/ui/lib/utils";
import { type ComponentProps, type ReactNode, useState } from "react";
import { toast } from "sonner";
import {
  DATABASES,
  type Database,
  DEFAULT_DATABASE_ID,
  databaseById,
  HARNESSES,
  type HarnessId,
  harnessName,
  supportsVersion,
  VERSIONS,
  type Version,
  versionLabel,
} from "./fixture";

export type ChipStyle = "toggles" | "menus";

const HARNESS_ITEMS = Object.fromEntries(
  HARNESSES.map((harness) => [harness.id, harness.name])
);

export function WorkbenchComposer({
  chipStyle = "toggles",
  className,
  placeholder = "What should the agent do in DHIS2?",
  defaultText = "",
  autoFocus = false,
}: {
  chipStyle?: ChipStyle;
  className?: string;
  placeholder?: string;
  defaultText?: string;
  autoFocus?: boolean;
}) {
  const [version, setVersion] = useState<Version>("43");
  const [database, setDatabase] = useState<Database>(() =>
    databaseById(DEFAULT_DATABASE_ID)
  );
  const [harness, setHarness] = useState<HarnessId>("claude-code");
  const [text, setText] = useState(defaultText);
  const canSubmit = text.trim().length > 0;

  const pickDatabase = (next: Database) => {
    setDatabase(next);
    if (!supportsVersion(next, version)) {
      setVersion(next.baseVersion);
    }
  };

  return (
    <TooltipProvider>
      <PromptInput
        className={cn("bg-background", className)}
        onSubmit={({ text: submitted, files }) => {
          if (submitted.trim().length === 0) {
            return;
          }
          toast.success(
            `Would start a run on DHIS2 ${versionLabel(version)} · ${database.name}`,
            {
              description: `${harnessName(harness)} · ${files.length} attachment${files.length === 1 ? "" : "s"} · “${submitted.slice(0, 80)}${submitted.length > 80 ? "…" : ""}”`,
            }
          );
          setText("");
        }}
      >
        <PromptInputHeader className="gap-1.5">
          {chipStyle === "toggles" ? (
            <VersionToggles
              database={database}
              onPick={setVersion}
              version={version}
            />
          ) : (
            <VersionMenu
              database={database}
              onPick={setVersion}
              version={version}
            />
          )}
          <span aria-hidden className="mx-0.5 h-4 w-px bg-border" />
          <DatabaseMenu database={database} onPick={pickDatabase} />
        </PromptInputHeader>
        <PromptInputBody>
          <PromptInputAttachments>
            {(file) => <PromptInputAttachment data={file} />}
          </PromptInputAttachments>
          <PromptInputTextarea
            autoFocus={autoFocus}
            className="min-h-20 text-sm"
            onChange={(event) => setText(event.currentTarget.value)}
            placeholder={placeholder}
            value={text}
          />
        </PromptInputBody>
        <PromptInputFooter>
          <PromptInputTools>
            <PromptInputActionMenu>
              <PromptInputActionMenuTrigger aria-label="Add attachments">
                <PlusIcon className="size-4" weight="bold" />
              </PromptInputActionMenuTrigger>
              <PromptInputActionMenuContent>
                <PromptInputActionAddAttachments label="Attach files" />
                <div className="px-2 pt-1 pb-1.5 text-[11px] text-muted-foreground">
                  Files land in <code>./attachments/</code> inside the sandbox.
                </div>
              </PromptInputActionMenuContent>
            </PromptInputActionMenu>
          </PromptInputTools>
          <PromptInputTools>
            <PromptInputSelect
              items={HARNESS_ITEMS}
              onValueChange={(value) => {
                if (value) {
                  setHarness(value as HarnessId);
                }
              }}
              value={harness}
            >
              <PromptInputSelectTrigger size="sm">
                <PromptInputSelectValue />
              </PromptInputSelectTrigger>
              <PromptInputSelectContent align="end">
                {HARNESSES.map((candidate) => (
                  <PromptInputSelectItem
                    key={candidate.id}
                    value={candidate.id}
                  >
                    {candidate.name}
                  </PromptInputSelectItem>
                ))}
              </PromptInputSelectContent>
            </PromptInputSelect>
            <PromptInputSubmit
              aria-disabled={!canSubmit}
              aria-label="Start run"
              className={cn(!canSubmit && "pointer-events-none opacity-40")}
            >
              <ArrowUpIcon className="size-4" weight="bold" />
            </PromptInputSubmit>
          </PromptInputTools>
        </PromptInputFooter>
      </PromptInput>
    </TooltipProvider>
  );
}

function Chip({
  icon,
  label,
  className,
  ...props
}: ComponentProps<"button"> & { icon?: ReactNode; label: ReactNode }) {
  return (
    <button
      className={cn(
        "inline-flex h-6 items-center gap-1 px-1.5 font-medium text-muted-foreground text-xs transition-colors hover:bg-accent hover:text-foreground aria-expanded:bg-accent aria-expanded:text-foreground",
        className
      )}
      type="button"
      {...props}
    >
      {icon}
      <span>{label}</span>
      <CaretDownIcon className="size-3 opacity-60" />
    </button>
  );
}

const disabledReason = (database: Database) =>
  `${database.name} was exported from DHIS2 ${versionLabel(database.baseVersion)} and can't run on anything older.`;

function VersionToggles({
  version,
  database,
  onPick,
}: {
  version: Version;
  database: Database;
  onPick: (version: Version) => void;
}) {
  return (
    <fieldset className="flex items-center gap-0.5">
      <legend className="sr-only">DHIS2 version</legend>
      {VERSIONS.map((candidate) => {
        const allowed = supportsVersion(database, candidate);
        const active = candidate === version;
        const chip = (
          <button
            aria-disabled={!allowed}
            aria-pressed={active}
            className={cn(
              "h-6 px-2 font-medium text-xs transition-colors",
              active
                ? "bg-foreground text-background"
                : "text-muted-foreground hover:bg-accent hover:text-foreground",
              !allowed &&
                "cursor-not-allowed text-muted-foreground/40 line-through decoration-muted-foreground/40 hover:bg-transparent hover:text-muted-foreground/40"
            )}
            onClick={() => {
              if (allowed) {
                onPick(candidate);
              }
            }}
            type="button"
          >
            {versionLabel(candidate)}
          </button>
        );
        if (allowed) {
          return <span key={candidate}>{chip}</span>;
        }
        return (
          <Tooltip key={candidate}>
            <TooltipTrigger render={chip} />
            <TooltipContent>{disabledReason(database)}</TooltipContent>
          </Tooltip>
        );
      })}
    </fieldset>
  );
}

function VersionMenu({
  version,
  database,
  onPick,
}: {
  version: Version;
  database: Database;
  onPick: (version: Version) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Chip
            icon={<StackIcon className="size-3.5" />}
            label={`DHIS2 ${versionLabel(version)}`}
          />
        }
      />
      <DropdownMenuContent align="start" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Version</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuRadioGroup
          onValueChange={(value) => onPick(value as Version)}
          value={version}
        >
          {VERSIONS.map((candidate) => {
            const allowed = supportsVersion(database, candidate);
            return (
              <DropdownMenuRadioItem
                disabled={!allowed}
                key={candidate}
                value={candidate}
              >
                <span>{versionLabel(candidate)}</span>
                {!allowed && (
                  <span className="ml-auto pl-4 text-[10px] text-muted-foreground">
                    older than {versionLabel(database.baseVersion)} base
                  </span>
                )}
              </DropdownMenuRadioItem>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function DatabaseMenu({
  database,
  onPick,
}: {
  database: Database;
  onPick: (database: Database) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Chip
            icon={<DatabaseIcon className="size-3.5" />}
            label={database.name}
          />
        }
      />
      <DropdownMenuContent align="start" className="min-w-64">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Database</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuRadioGroup
          onValueChange={(value) => onPick(databaseById(String(value)))}
          value={database.id}
        >
          {DATABASES.map((candidate) => (
            <DropdownMenuRadioItem key={candidate.id} value={candidate.id}>
              <span>{candidate.name}</span>
              <span className="ml-auto pl-4 text-[10px] text-muted-foreground">
                base {versionLabel(candidate.baseVersion)}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        <DropdownMenuSeparator />
        <div className="px-2 py-1.5 text-[11px] text-muted-foreground">
          Manage databases on the Settings page.
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
