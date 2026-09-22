import { getAuth } from "@workspace/backend/auth";
import { headers } from "next/headers";
import { cache } from "react";
import "server-only";

export const getSession = cache(async () =>
  getAuth().api.getSession({ headers: await headers() })
);

export const isAuthenticated = async (): Promise<boolean> =>
  (await getSession()) !== null;
