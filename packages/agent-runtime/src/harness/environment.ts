import { z } from "zod";

import type { Environment } from "./types.ts";
import { ExecutionHarnessConfigurationError } from "./types.ts";

/* eslint-disable github/no-then, promise/prefer-await-to-then -- Zod catch defines a schema fallback and requires its argument. */
export const environmentSetting = z
  .string()
  .trim()
  .min(1)
  .optional()
  .catch(undefined);
/* eslint-enable github/no-then, promise/prefer-await-to-then */

export const reasoningEffortSetting = (environmentVariable: string) =>
  environmentSetting.pipe(
    z
      .enum(["low", "medium", "high"], {
        error: (issue) =>
          `${environmentVariable} must be one of low, medium, or high; received ${JSON.stringify(issue.input)}.`,
      })
      .default("medium")
  );

export const parseHarnessEnvironment = <Schema extends z.ZodType>(
  schema: Schema,
  environment: Environment
): z.output<Schema> => {
  const result = schema.safeParse(environment);

  if (!result.success) {
    throw new ExecutionHarnessConfigurationError(
      result.error.issues.map((issue) => issue.message).join(" ")
    );
  }

  return result.data;
};
