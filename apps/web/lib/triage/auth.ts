import { redirect } from "next/navigation"

import { isAuthenticated } from "@/lib/auth-server"
import { authorizeHarborApiKey } from "@/lib/triage/harbor"

export async function requireTriagePageAuthentication() {
  if (!(await isAuthenticated())) {
    redirect("/login")
  }
}

export type TriagePrincipal =
  | { kind: "user" }
  | { kind: "harbor"; apiKey: string }

export async function authorizeTriageRequest(
  request: Request,
  permission: "start" | "read"
): Promise<TriagePrincipal | null> {
  if (await isAuthenticated()) {
    return { kind: "user" }
  }

  const apiKey = request.headers.get("x-api-key")?.trim()
  if (!apiKey || !(await authorizeHarborApiKey(apiKey, permission))) {
    return null
  }

  return { kind: "harbor", apiKey }
}
