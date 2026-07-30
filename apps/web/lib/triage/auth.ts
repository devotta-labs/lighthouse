import { timingSafeEqual } from "node:crypto"
import { redirect } from "next/navigation"

import { isAuthenticated } from "@/lib/auth-server"

export function matchesSecret(candidate: string, expected: string) {
  const candidateBytes = Buffer.from(candidate)
  const expectedBytes = Buffer.from(expected)
  return (
    candidateBytes.length === expectedBytes.length &&
    timingSafeEqual(candidateBytes, expectedBytes)
  )
}

export async function requireTriagePageAuthentication() {
  if (!(await isAuthenticated())) {
    redirect("/login")
  }
}

export async function authorizeTriageRequest(request: Request) {
  if (await isAuthenticated()) {
    return { workflowSecret: undefined }
  }

  const expected =
    process.env.TRIAGE_WORKFLOW_SECRET ??
    process.env.CODEX_CREDENTIAL_POOL_SECRET
  const authorization = request.headers.get("authorization")
  const workflowSecret = authorization?.startsWith("Bearer ")
    ? authorization.slice("Bearer ".length)
    : undefined

  if (
    !expected ||
    !workflowSecret ||
    !matchesSecret(workflowSecret, expected)
  ) {
    return null
  }

  return { workflowSecret }
}
