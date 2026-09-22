import { fetchRequestHandler } from "@trpc/server/adapters/fetch";
import { appRouter } from "@workspace/backend/trpc";
import { createContext } from "@workspace/backend/trpc/init";

const handler = (request: Request) =>
  fetchRequestHandler({
    createContext: () => createContext({ headers: request.headers }),
    endpoint: "/api/trpc",
    req: request,
    router: appRouter,
  });

export { handler as GET, handler as POST };
