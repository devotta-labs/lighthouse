import { betterAuth } from "better-auth/minimal";

import { createAuthOptions } from "../auth";

// SAFETY: The Convex adapter requires a context even for CLI schema generation. This
// entry point never executes database operations; runtime auth uses a real ctx.
export const auth = betterAuth(createAuthOptions({} as never));
