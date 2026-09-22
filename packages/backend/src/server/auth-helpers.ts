import { createHash, timingSafeEqual } from "node:crypto";

import { eq, inArray } from "drizzle-orm";

import type { Db } from "../db/client";
import { triageRuns, user, workbenchTurns } from "../db/schema";

export const sha256 = (value: string): string =>
  createHash("sha256").update(value).digest("hex");

const constantTimeEqual = (left: string, right: string): boolean => {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
};

export const authUserNames = async (
  db: Db,
  rawUserIds: readonly string[]
): Promise<Map<string, string>> => {
  const userIds = [...new Set(rawUserIds)];

  if (userIds.length === 0) {
    return new Map();
  }

  const rows = await db
    .select({ id: user.id, name: user.name })
    .from(user)
    .where(inArray(user.id, userIds));

  return new Map(rows.map((row) => [row.id, row.name]));
};

export const requireRunCapability = async (
  db: Db,
  runId: string,
  workflowToken: string
) => {
  const [run] = await db
    .select()
    .from(triageRuns)
    .where(eq(triageRuns.id, runId))
    .limit(1);

  if (
    !(
      run?.workflowCapabilityHash &&
      constantTimeEqual(sha256(workflowToken), run.workflowCapabilityHash)
    )
  ) {
    throw new Error("Not authenticated");
  }

  return run;
};

export const requireWorkbenchTurnCapability = async (
  db: Db,
  turnId: string,
  workflowToken: string
) => {
  const [turn] = await db
    .select()
    .from(workbenchTurns)
    .where(eq(workbenchTurns.id, turnId))
    .limit(1);

  if (
    !(
      turn?.workflowCapabilityHash &&
      constantTimeEqual(sha256(workflowToken), turn.workflowCapabilityHash)
    )
  ) {
    throw new Error("Not authenticated");
  }

  return turn;
};
