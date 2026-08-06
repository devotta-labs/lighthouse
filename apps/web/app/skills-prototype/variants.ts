export const VARIANTS = [
  { key: "a", label: "Docs site" },
  { key: "b", label: "IDE file viewer" },
  { key: "c", label: "Gallery profile" },
] as const;

export type VariantKey = (typeof VARIANTS)[number]["key"];

export function resolveVariant(raw: string | undefined): VariantKey {
  const match = VARIANTS.find((variant) => variant.key === raw);
  return match?.key ?? "a";
}
