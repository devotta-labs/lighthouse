"use node";

import { APIError, Sandbox } from "@vercel/sandbox";
import { v } from "convex/values";

import {
  WORKBENCH_SANDBOX_PORTS,
  WORKBENCH_SHARE_TTL_MS,
  workbenchSandboxName,
} from "../src/workbench";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action } from "./_generated/server";

const DHIS2_WEB_PORT = 8080;

const getVercelAuth = () => {
  const projectId = process.env.VERCEL_PROJECT_ID;
  const teamId = process.env.VERCEL_TEAM_ID;
  const token = process.env.VERCEL_TOKEN;
  if (!(projectId && teamId && token)) {
    throw new Error("Vercel Sandbox credentials are not configured");
  }
  return { projectId, teamId, token };
};

const getSandbox = async (runId: Id<"workbenchRuns">): Promise<Sandbox> =>
  await Sandbox.get({
    ...getVercelAuth(),
    name: workbenchSandboxName(runId),
    resume: false,
  });

const isMissingSandboxError = (error: unknown): boolean =>
  error instanceof APIError &&
  (error.response.status === 404 || error.response.status === 410);

const validSharePort = (port: number): void => {
  if (!(Number.isInteger(port) && port >= 1 && port <= 65_535)) {
    throw new Error(`Invalid port: ${port}`);
  }
  if ((WORKBENCH_SANDBOX_PORTS as readonly number[]).includes(port)) {
    throw new Error(
      `Port ${port} is reserved by the agent bridge and cannot be shared`
    );
  }
};

export const shareInstance = action({
  args: {
    port: v.optional(v.number()),
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const port = args.port ?? DHIS2_WEB_PORT;
    const { runId } = await ctx.runQuery(
      internal.workbenchSharing.authorizeShare,
      { turnId: args.turnId, workflowToken: args.workflowToken }
    );
    validSharePort(port);

    let sandbox: Sandbox;
    try {
      sandbox = await getSandbox(runId);
    } catch (error) {
      if (isMissingSandboxError(error)) {
        throw new Error("The run's sandbox no longer exists", {
          cause: error,
        });
      }
      throw error;
    }

    const exposed = sandbox.routes.map((route) => route.port);
    if (!exposed.includes(port)) {
      await sandbox.update({ ports: [...exposed, port] });
      sandbox = await getSandbox(runId);
    }
    const url = sandbox.domain(port);
    const expiresAt = Date.now() + WORKBENCH_SHARE_TTL_MS;
    await ctx.runMutation(internal.workbenchSharing.recordSharedInstance, {
      expiresAt,
      port,
      runId,
      url,
    });
    return { expiresAt, port, url };
  },
});

export const unshareInstance = action({
  args: {
    port: v.optional(v.number()),
    turnId: v.id("workbenchTurns"),
    workflowToken: v.string(),
  },
  handler: async (ctx, args) => {
    const port = args.port ?? DHIS2_WEB_PORT;
    const { runId } = await ctx.runQuery(
      internal.workbenchSharing.authorizeShare,
      { turnId: args.turnId, workflowToken: args.workflowToken }
    );
    validSharePort(port);

    try {
      const sandbox = await getSandbox(runId);
      const exposed = sandbox.routes.map((route) => route.port);
      if (exposed.includes(port)) {
        await sandbox.update({
          ports: exposed.filter((routePort) => routePort !== port),
        });
      }
    } catch (error) {
      if (!isMissingSandboxError(error)) {
        throw error;
      }
    }

    await ctx.runMutation(internal.workbenchSharing.removeSharedInstance, {
      port,
      runId,
    });
    return { port };
  },
});
