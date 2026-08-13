import { z } from "zod";

import {
  type Environment,
  ExecutionHarnessConfigurationError,
} from "./types.ts";

export const environmentSetting = z
  .string()
  .trim()
  .min(1)
  .optional()
  .catch(undefined);

export const reasoningEffortSetting = (environmentVariable: string) =>
  environmentSetting.pipe(
    z
      .enum(["low", "medium", "high"], {
        error: (issue) =>
          `${environmentVariable} must be one of low, medium, or high; received ${JSON.stringify(issue.input)}.`,
      })
      .default("medium")
  );

export function parseHarnessEnvironment<Schema extends z.ZodType>(
  schema: Schema,
  environment: Environment
): z.output<Schema> {
  const result = schema.safeParse(environment);
  if (!result.success) {
    throw new ExecutionHarnessConfigurationError(
      result.error.issues.map((issue) => issue.message).join(" ")
    );
  }
  return result.data;
}
