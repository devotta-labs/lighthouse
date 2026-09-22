import { createWorld } from "@workflow/world-postgres";

import { DEFAULT_DATABASE_URL } from "./db/client";

export const createWorkflowWorld = () =>
  createWorld({
    connectionString: process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL,
  });
