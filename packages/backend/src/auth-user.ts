import { convexToZod } from "convex-helpers/server/zod4";
import { z } from "zod";

import { tables } from "../convex/betterAuth/schema";

export const authUserSchema = convexToZod(
  tables.user.validator.pick("createdAt", "email", "name", "role")
).extend({ _id: z.string() });

export type AuthUser = z.infer<typeof authUserSchema>;
