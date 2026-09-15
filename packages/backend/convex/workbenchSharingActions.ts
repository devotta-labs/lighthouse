"use node";

import { APIError, Sandbox } from "@vercel/sandbox";
import { v } from "convex/values";

import {
  WORKBENCH_SANDBOX_PORTS,
  WORKBENCH_SHARE_TTL_MS,
  WORKBENCH_SHAREABLE_PORTS,
  workbenchSandboxName,
} from "../src/workbench";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { action, internalAction } from "./_generated/server";

const DHIS2_WEB_PORT = 8080;
const ROUTE_SYNC_ATTEMPTS = 3;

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
  if (!(WORKBENCH_SHAREABLE_PORTS as readonly number[]).includes(port)) {
    throw new Error(`Port ${port} is not allowed to be shared publicly`);
  }
};

const hasAllPorts = (sandbox: Sandbox, ports: number[]): boolean => {
  const exposed = sandbox.routes.map((route) => route.port);
  return ports.every((port) => exposed.includes(port));
};

// Route updates are full-list replacements, so concurrent calls can revert each
// other. Re-read routes each attempt until the desired port state holds.
const syncExposedPorts = async (
  runId: Id<"workbenchRuns">,
  desired: (exposed: number[]) => number[],
  satisfied: (sandbox: Sandbox) => boolean
): Promise<Sandbox> => {
  let sandbox = await getSandbox(runId);
  for (let attempt = 0; attempt < ROUTE_SYNC_ATTEMPTS; attempt += 1) {
    if (satisfied(sandbox)) {
      return sandbox;
    }
    const exposed = sandbox.routes.map((route) => route.port);
    await sandbox.update({ ports: desired(exposed) });
    sandbox = await getSandbox(runId);
  }
  return sandbox;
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
      sandbox = await syncExposedPorts(
        runId,
        (exposed) => (exposed.includes(port) ? exposed : [...exposed, port]),
        (current) => hasAllPorts(current, [port])
      );
    } catch (error) {
      if (isMissingSandboxError(error)) {
        throw new Error("The run's sandbox no longer exists", {
          cause: error,
        });
      }
      throw error;
    }
    if (!hasAllPorts(sandbox, [port])) {
      throw new Error(`Port ${port} could not be exposed on the sandbox`);
    }
    const url = sandbox.domain(port);
    const expiresAt = Date.now() + WORKBENCH_SHARE_TTL_MS;
    try {
      await ctx.runMutation(internal.workbenchSharing.recordSharedInstance, {
        expiresAt,
        port,
        runId,
        url,
      });
    } catch (error) {
      // The run was claimed for cleanup between authorization and recording;
      // roll back the route so no dead URL is exposed.
      try {
        await syncExposedPorts(
          runId,
          (exposed) => exposed.filter((routePort) => routePort !== port),
          (current) => !hasAllPorts(current, [port])
        );
      } catch {
        // Sandbox is already gone; nothing to roll back.
      }
      throw error;
    }
    // A concurrent expiry may have deregistered the route between our port
    // update and the record; re-verify so the URL we just stored is live.
    try {
      await syncExposedPorts(
        runId,
        (exposed) => (exposed.includes(port) ? exposed : [...exposed, port]),
        (current) => hasAllPorts(current, [port])
      );
    } catch (error) {
      if (!isMissingSandboxError(error)) {
        throw error;
      }
    }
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
      await syncExposedPorts(
        runId,
        (exposed) => exposed.filter((routePort) => routePort !== port),
        (current) => !hasAllPorts(current, [port])
      );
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

export const expireSharedInstance = internalAction({
  args: {
    expiresAt: v.number(),
    port: v.number(),
    runId: v.id("workbenchRuns"),
  },
  handler: async (ctx, args) => {
    const stored = await ctx.runQuery(
      internal.workbenchSharing.shareRecordExpiresAt,
      { port: args.port, runId: args.runId }
    );
    if (stored !== args.expiresAt) {
      return;
    }
    const removed = await ctx.runMutation(
      internal.workbenchSharing.removeExpiredSharedInstance,
      { expiresAt: args.expiresAt, port: args.port, runId: args.runId }
    );
    if (!removed) {
      return;
    }
    try {
      await syncExposedPorts(
        args.runId,
        (exposed) => exposed.filter((routePort) => routePort !== args.port),
        (current) => !hasAllPorts(current, [args.port])
      );
    } catch (error) {
      if (!isMissingSandboxError(error)) {
        throw error;
      }
      return;
    }
    // A re-share may have landed while the route was being removed. Restore it.
    const renewed = await ctx.runQuery(
      internal.workbenchSharing.shareRecordExpiresAt,
      { port: args.port, runId: args.runId }
    );
    if (renewed === null) {
      return;
    }
    try {
      await syncExposedPorts(
        args.runId,
        (exposed) =>
          exposed.includes(args.port) ? exposed : [...exposed, args.port],
        (current) => hasAllPorts(current, [args.port])
      );
    } catch (error) {
      if (!isMissingSandboxError(error)) {
        throw error;
      }
    }
  },
});
