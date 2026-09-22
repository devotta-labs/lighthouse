import type { Icon } from "@phosphor-icons/react";
import {
  FileTextIcon,
  FlagCheckeredIcon,
  GlobeIcon,
  ListChecksIcon,
  MagnifyingGlassIcon,
  MegaphoneIcon,
  PencilSimpleIcon,
  RobotIcon,
  SparkleIcon,
  TerminalIcon,
  UploadSimpleIcon,
  WrenchIcon,
} from "@phosphor-icons/react";
import { getToolName } from "ai";

import type { ActivityItem, ToolPartType, TriageToolPart } from "./parts";

const basename = (path: string) => path.split("/").pop() || path;

const hostname = (url: string) => {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
};

const fileLabel = (verb: string, path: string | undefined) =>
  path === undefined ? `${verb} a file` : `${verb} ${basename(path)}`;

const describeFileTool = (
  part: Extract<
    TriageToolPart,
    { type: "tool-read" | "tool-write" | "tool-edit" | "tool-NotebookEdit" }
  >
): DescribeToolPartResult => {
  switch (part.type) {
    case "tool-read": {
      return {
        icon: FileTextIcon,
        label: fileLabel("Read", part.input?.file_path),
      };
    }

    case "tool-write": {
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Wrote", part.input?.file_path),
      };
    }

    case "tool-edit": {
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.file_path),
      };
    }

    case "tool-NotebookEdit": {
      return {
        icon: PencilSimpleIcon,
        label: fileLabel("Edited", part.input?.notebook_path),
      };
    }

    default: {
      throw new Error("Unsupported describeFileTool operation");
    }
  }
};

const describeShellTool = (
  part: Extract<
    TriageToolPart,
    { type: "tool-bash" | "tool-Monitor" | "tool-glob" | "tool-grep" }
  >
): DescribeToolPartResult => {
  switch (part.type) {
    case "tool-bash":
    case "tool-Monitor": {
      return {
        icon: TerminalIcon,
        label:
          part.input?.description ?? part.input?.command ?? "Ran a command",
      };
    }

    case "tool-glob": {
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Listed files matching ${part.input.pattern}`
          : "Listed files",
      };
    }

    case "tool-grep": {
      return {
        icon: MagnifyingGlassIcon,
        label: part.input?.pattern
          ? `Searched for ${part.input.pattern}`
          : "Searched the code",
      };
    }

    default: {
      throw new Error("Unsupported describeShellTool operation");
    }
  }
};

const describeWebTool = (
  part: Extract<
    TriageToolPart,
    { type: "tool-webSearch" | "tool-WebFetch" | "tool-Skill" }
  >
): DescribeToolPartResult => {
  switch (part.type) {
    case "tool-webSearch": {
      return {
        icon: GlobeIcon,
        label: part.input?.query
          ? `Searched the web for ${part.input.query}`
          : "Searched the web",
      };
    }

    case "tool-WebFetch": {
      return {
        icon: GlobeIcon,
        label: part.input?.url
          ? `Fetched ${hostname(part.input.url)}`
          : "Fetched a page",
      };
    }

    case "tool-Skill": {
      return {
        icon: SparkleIcon,
        label: part.input?.skill
          ? `Loaded the ${part.input.skill} skill`
          : "Loaded a skill",
      };
    }

    default: {
      throw new Error("Unsupported describeWebTool operation");
    }
  }
};

const describeAgentTool = (
  part: Extract<
    TriageToolPart,
    {
      type:
        | "tool-Agent"
        | "tool-upload_artifact"
        | "tool-report_harness_feedback";
    }
  >
): DescribeToolPartResult => {
  switch (part.type) {
    case "tool-Agent": {
      return {
        icon: RobotIcon,
        label: part.input?.description ?? "Ran a subagent",
      };
    }

    case "tool-upload_artifact": {
      return {
        icon: UploadSimpleIcon,
        label: part.input?.displayName
          ? `Uploaded ${part.input.displayName}`
          : "Uploaded an artifact",
      };
    }

    case "tool-report_harness_feedback": {
      return {
        icon: MegaphoneIcon,
        label: part.input?.summary
          ? `Reported harness feedback: ${part.input.summary}`
          : "Reported harness feedback",
      };
    }

    default: {
      throw new Error("Unsupported describeAgentTool operation");
    }
  }
};

export const describeToolPart = (
  part: TriageToolPart
): DescribeToolPartResult => {
  switch (part.type) {
    case "tool-read": {
      return describeFileTool(part);
    }

    case "tool-write": {
      return describeFileTool(part);
    }

    case "tool-edit": {
      return describeFileTool(part);
    }

    case "tool-NotebookEdit": {
      return describeFileTool(part);
    }

    case "tool-bash":
    case "tool-Monitor": {
      return describeShellTool(part);
    }

    case "tool-glob": {
      return describeShellTool(part);
    }

    case "tool-grep": {
      return describeShellTool(part);
    }

    case "tool-webSearch": {
      return describeWebTool(part);
    }

    case "tool-WebFetch": {
      return describeWebTool(part);
    }

    case "tool-TodoWrite":
    case "tool-TaskCreate":
    case "tool-TaskUpdate": {
      return { icon: ListChecksIcon, label: "Updated the plan" };
    }

    case "tool-Skill": {
      return describeWebTool(part);
    }

    case "tool-Agent": {
      return describeAgentTool(part);
    }

    case "tool-upload_artifact": {
      return describeAgentTool(part);
    }

    case "tool-report_harness_feedback": {
      return describeAgentTool(part);
    }

    case "tool-report_result": {
      return { icon: FlagCheckeredIcon, label: "Submitted the triage result" };
    }

    case "tool-report_verdict": {
      return {
        icon: FlagCheckeredIcon,
        label: "Submitted the verifier verdict",
      };
    }

    default: {
      return { icon: WrenchIcon, label: getToolName(part) };
    }
  }
};

const TOOL_SUMMARY_CATEGORIES: Partial<Record<ToolPartType, string>> = {
  "tool-Agent": "Ran subagents",
  "tool-Monitor": "Ran commands",
  "tool-NotebookEdit": "Edited files",
  "tool-Skill": "Loaded skills",
  "tool-TaskCreate": "Planned",
  "tool-TaskList": "Planned",
  "tool-TaskUpdate": "Planned",
  "tool-TodoWrite": "Planned",
  "tool-WebFetch": "Browsed the web",
  "tool-bash": "Ran commands",
  "tool-edit": "Edited files",
  "tool-glob": "Explored files",
  "tool-grep": "Searched the code",
  "tool-read": "Read files",
  "tool-report_harness_feedback": "Reported harness feedback",
  "tool-report_result": "Reported the result",
  "tool-report_verdict": "Reported the verdict",
  "tool-upload_artifact": "Uploaded artifacts",
  "tool-webSearch": "Browsed the web",
  "tool-write": "Edited files",
};

export const groupSummary = (items: ActivityItem[]) => {
  const labelSet = new Set<string>();

  for (const item of items) {
    const label =
      item.kind === "reasoning"
        ? "Thought"
        : (TOOL_SUMMARY_CATEGORIES[item.part.type] ?? "Used tools");

    labelSet.add(label);
  }

  const labels = [...labelSet];
  const shown = labels.slice(0, 2).join(", ");

  return labels.length > 2 ? `${shown}…` : shown;
};

export const HIDDEN_OUTPUT_TYPES = new Set<ToolPartType>([
  "tool-read",
  "tool-glob",
  "tool-grep",
  "tool-webSearch",
  "tool-WebFetch",
  "tool-Skill",
  "tool-ToolSearch",
  "tool-TodoWrite",
  "tool-TaskCreate",
  "tool-TaskUpdate",
  "tool-TaskGet",
  "tool-TaskList",
  "tool-TaskOutput",
  "tool-TaskStop",
  "tool-ListMcpResources",
  "tool-ReadMcpResource",
]);

interface DescribeToolPartResult {
  icon: Icon;
  label: string;
}
