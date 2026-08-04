import { httpRouter } from "convex/server";

import { env } from "./_generated/server";
import { authComponent, createAuth } from "./auth";
import {
  authorize as authorizeHarbor,
  getRun as getHarborRun,
  startRun as startHarborRun,
} from "./harbor";

const http = httpRouter();

authComponent.registerRoutesLazy(http, createAuth, {
  cors: true,
  trustedOrigins: [env.SITE_URL ?? "http://localhost:3000"],
});

http.route({
  handler: authorizeHarbor,
  method: "POST",
  path: "/service/triage/authorize",
});
http.route({
  handler: startHarborRun,
  method: "POST",
  path: "/service/triage/runs",
});
http.route({
  handler: getHarborRun,
  method: "GET",
  pathPrefix: "/service/triage/runs/",
});

export default http;
