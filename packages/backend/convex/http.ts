import { httpRouter } from "convex/server"

import { env } from "./_generated/server"
import { authComponent, createAuth } from "./auth"

const http = httpRouter()

authComponent.registerRoutesLazy(http, createAuth, {
  cors: true,
  trustedOrigins: [env.SITE_URL ?? "http://localhost:3000"],
})

export default http
