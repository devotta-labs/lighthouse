export function triageSessionId(runId: string): string {
  return `triage-${runId}`;
}

export function verifierSessionId(runId: string): string {
  return `verifier-${runId}`;
}
