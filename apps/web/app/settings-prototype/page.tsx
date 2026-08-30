import { SettingsPrototype } from "./settings-prototype-client";
import { resolveVariant } from "./variants";

export default async function SettingsPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string; empty?: string }>;
}) {
  const { variant: rawVariant, empty } = await searchParams;
  const variant = resolveVariant(rawVariant);
  const isEmpty = empty === "1";

  return (
    <SettingsPrototype
      empty={isEmpty}
      key={isEmpty ? "empty" : "seeded"}
      variant={variant}
    />
  );
}
