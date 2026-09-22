import { initTRPC, TRPCError } from "@trpc/server";
import { ZodError } from "zod";

import { getAuth } from "../auth";
import type { Db } from "../db/client";
import { getDb, withTransaction } from "../db/client";
import { AppError } from "../errors";

export interface SessionUser {
  email: string;
  id: string;
  name: string;
  role?: string | null;
}

export interface Context {
  db: Db;
  headers: Headers;
  user: SessionUser | null;
}

export const createContext = async ({
  db = getDb(),
  headers,
}: {
  db?: Db;
  headers: Headers;
}): Promise<Context> => {
  const session = await getAuth().api.getSession({ headers });

  return { db, headers, user: session?.user ?? null };
};

export const createServiceContext = (db: Db = getDb()): Context => ({
  db,
  headers: new Headers(),
  user: null,
});

const t = initTRPC.context<Context>().create({
  errorFormatter: (options) => ({
    ...options.shape,
    data: {
      ...options.shape.data,
      appCode:
        options.error.cause instanceof AppError
          ? options.error.cause.code
          : null,
      zodError:
        options.error.cause instanceof ZodError
          ? options.error.cause.issues
          : null,
    },
  }),
});

export const { createCallerFactory, router } = t;

export const publicProcedure = t.procedure;

const transactional = t.middleware(async ({ ctx, next: proceed }) => {
  const outcome = await withTransaction(ctx.db, async (tx) => {
    const result = await proceed({ ctx: { db: tx } });

    if (result.ok) {
      return result;
    }

    throw result.error;
  });

  return outcome;
});

const authenticated = t.middleware(({ ctx, next }) => {
  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: "Not authenticated" });
  }

  return next({ ctx: { user: ctx.user } });
});

const adminOnly = authenticated.unstable_pipe(({ ctx, next }) => {
  if ((ctx.user.role ?? "user") !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: "Forbidden" });
  }

  return next();
});

export const authedProcedure = t.procedure.use(authenticated);

export const adminProcedure = t.procedure.use(adminOnly);

export const publicMutationProcedure = publicProcedure.use(transactional);

export const authedMutationProcedure = authedProcedure.use(transactional);

export const adminMutationProcedure = adminProcedure.use(transactional);
