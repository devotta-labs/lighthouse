import type { RunStatus } from "../fixture";

export const RUN_PAGE_VARIANTS = [
  { key: "a", name: "Split" },
  { key: "b", name: "Inspector" },
  { key: "c", name: "Dossier" },
] as const;

export type RunPageVariantKey = (typeof RUN_PAGE_VARIANTS)[number]["key"];

export function resolveRunPageVariant(
  raw: string | undefined
): RunPageVariantKey {
  const match = RUN_PAGE_VARIANTS.find((variant) => variant.key === raw);
  return match?.key ?? "a";
}

export const RUN_STATUSES: RunStatus[] = ["running", "idle", "ended", "failed"];

export function resolveRunStatus(raw: string | undefined): RunStatus {
  const match = RUN_STATUSES.find((status) => status === raw);
  return match ?? "idle";
}
