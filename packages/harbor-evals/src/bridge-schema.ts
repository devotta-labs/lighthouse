import { executionHarnessProviderSchema } from "@workspace/backend/triage-schemas";
import { z } from "zod";

const strings = z.array(z.string());

const environment = z.record(z.string(), z.string());

const matcher = z.strictObject({
  exact: z.string().optional(),
  regex: z.string().optional(),
  startsWith: z.string().optional(),
});

const keyValueMatcher = z.strictObject({
  key: matcher.optional(),
  value: matcher.optional(),
});

const match = z
  .strictObject({
    headers: z.array(keyValueMatcher).optional(),
    method: strings.optional(),
    path: matcher.optional(),
    queryString: z.array(keyValueMatcher).optional(),
  })
  .optional();

const rule = z.union([
  z.strictObject({
    match,
    transform: z.array(z.strictObject({ headers: environment.optional() })),
  }),
  z.strictObject({ forwardURL: z.string(), match }),
]);

export const networkPolicySchema = z.union([
  z.enum(["allow-all", "deny-all"]),
  z.strictObject({
    allow: z.union([strings, z.record(z.string(), z.array(rule))]).optional(),
    subnets: z
      .strictObject({ allow: strings.optional(), deny: strings.optional() })
      .optional(),
  }),
]);

const base = z.object({ sandboxName: z.string().min(1) });

const timeoutMs = z.number().positive().optional();

const fileTransfer = base.extend({
  sourcePath: z.string().min(1),
  targetPath: z.string().min(1),
});

export const bridgeRequestSchema = z.discriminatedUnion("operation", [
  base.extend({
    env: environment.default({}),
    harnessProvider: executionHarnessProviderSchema,
    networkPolicy: networkPolicySchema.optional(),
    operation: z.literal("start"),
    ports: z.array(z.number().int().min(1).max(65_535)).optional(),
    timeoutMs,
    vcpus: z.number().int().positive().optional(),
  }),
  base.extend({
    command: z.string(),
    cwd: z.string().optional(),
    env: environment.default({}),
    operation: z.literal("exec"),
    timeoutMs,
    user: z.union([z.string(), z.number().int()]).nullish(),
  }),
  fileTransfer.extend({ operation: z.literal("upload") }),
  fileTransfer.extend({ operation: z.literal("download") }),
  base.extend({
    networkPolicy: networkPolicySchema,
    operation: z.literal("network-policy"),
  }),
  base.extend({ operation: z.literal("stop") }),
  base.extend({ operation: z.literal("delete") }),
]);

export type BridgeRequest = z.infer<typeof bridgeRequestSchema>;
