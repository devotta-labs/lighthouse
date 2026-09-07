import { executionHarnessProviderSchema } from "@workspace/backend/triage-schemas";
import { z } from "zod";

const strings = z.array(z.string());
const environment = z.record(z.string(), z.string());
const matcher = z
  .object({
    exact: z.string().optional(),
    startsWith: z.string().optional(),
    regex: z.string().optional(),
  })
  .strict();
const keyValueMatcher = z
  .object({ key: matcher.optional(), value: matcher.optional() })
  .strict();
const match = z
  .object({
    path: matcher.optional(),
    method: strings.optional(),
    queryString: z.array(keyValueMatcher).optional(),
    headers: z.array(keyValueMatcher).optional(),
  })
  .strict()
  .optional();
const rule = z.union([
  z
    .object({
      match,
      transform: z.array(
        z.object({ headers: environment.optional() }).strict()
      ),
    })
    .strict(),
  z.object({ match, forwardURL: z.string() }).strict(),
]);

export const networkPolicySchema = z.union([
  z.enum(["allow-all", "deny-all"]),
  z
    .object({
      allow: z.union([strings, z.record(z.string(), z.array(rule))]).optional(),
      subnets: z
        .object({ allow: strings.optional(), deny: strings.optional() })
        .strict()
        .optional(),
    })
    .strict(),
]);

const base = z.object({ sandboxName: z.string().min(1) });
const timeoutMs = z.number().positive().optional();
const fileTransfer = base.extend({
  sourcePath: z.string().min(1),
  targetPath: z.string().min(1),
});

export const bridgeRequestSchema = z.discriminatedUnion("operation", [
  base.extend({
    operation: z.literal("start"),
    harnessProvider: executionHarnessProviderSchema,
    env: environment.default({}),
    networkPolicy: networkPolicySchema.optional(),
    ports: z.array(z.number().int().min(1).max(65_535)).optional(),
    vcpus: z.number().int().positive().optional(),
    timeoutMs,
  }),
  base.extend({
    operation: z.literal("exec"),
    command: z.string(),
    user: z.union([z.string(), z.number().int()]).nullish(),
    cwd: z.string().optional(),
    env: environment.default({}),
    timeoutMs,
  }),
  fileTransfer.extend({ operation: z.literal("upload") }),
  fileTransfer.extend({ operation: z.literal("download") }),
  base.extend({
    operation: z.literal("network-policy"),
    networkPolicy: networkPolicySchema,
  }),
  base.extend({ operation: z.literal("stop") }),
  base.extend({ operation: z.literal("delete") }),
]);
export type BridgeRequest = z.infer<typeof bridgeRequestSchema>;
