import { defineSchema } from "convex/server";

import { tables as generatedTables } from "./generatedSchema";

export const tables = {
  ...generatedTables,
  apikey: generatedTables.apikey
    .index("key", ["key"])
    .index("expiresAt", ["expiresAt"])
    .index("referenceId", ["referenceId"]),
};

export default defineSchema(tables);
