import { getAuth } from "@workspace/backend/auth";
import { toNextJsHandler } from "better-auth/next-js";

export const { GET, POST } = toNextJsHandler((request: Request) =>
  getAuth().handler(request)
);
