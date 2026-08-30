export const VARIANTS = [
  { key: "a", name: "Registry table" },
  { key: "b", name: "Ledger" },
  { key: "c", name: "Sections" },
] as const;

export type VariantKey = (typeof VARIANTS)[number]["key"];

export function resolveVariant(raw: string | undefined): VariantKey {
  const match = VARIANTS.find((variant) => variant.key === raw);
  return match?.key ?? "a";
}
