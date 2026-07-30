import { httpRouter } from "convex/server"

import { env } from "./_generated/server"
import { authComponent, createAuth } from "./auth"
import {
  authorize as authorizeHarbor,
  getRun as getHarborRun,
  startRun as startHarborRun,
} from "./harbor"

const http = httpRouter()

authComponent.registerRoutesLazy(http, createAuth, {
  cors: true,
  trustedOrigins: [env.SITE_URL ?? "http://localhost:3000"],
})

http.route({
  path: "/service/triage/authorize",
  method: "POST",
  handler: authorizeHarbor,
})
http.route({
  path: "/service/triage/runs",
  method: "POST",
  handler: startHarborRun,
})
http.route({
  pathPrefix: "/service/triage/runs/",
  method: "GET",
  handler: getHarborRun,
})

export default http
