import { SettingsPrototype } from "./settings-prototype-client";
import { resolveVariant } from "./variants";

export default async function SettingsPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; empty?: string; nav?: string }>;
}) {
  const { variant: rawVariant, empty, nav } = await searchParams;
  const variant = resolveVariant(rawVariant);
  const navPlacement =
    nav === "footer" ? ("footer" as const) : ("sidebar" as const);
  const isEmpty = empty === "1";

  return (
    <SettingsPrototype
      empty={isEmpty}
      key={isEmpty ? "empty" : "seeded"}
      nav={navPlacement}
      variant={variant}
    />
  );
}
