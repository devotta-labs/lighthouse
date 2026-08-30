"use client";

import { Suspense, useState } from "react";
import {
  DATABASES,
  type DatabaseDraft,
  type PrototypeDatabase,
} from "./fixture";
import { PrototypeShell } from "./prototype-shell";
import { PrototypeSwitcher } from "./prototype-switcher";
import { EmptyToggle } from "./toggles";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { VARIANTS, type VariantKey } from "./variants";

export function SettingsPrototype({
  empty,
  variant,
}: {
  empty: boolean;
  variant: VariantKey;
}) {
  const [databases, setDatabases] = useState<PrototypeDatabase[]>(
    empty ? [] : DATABASES
  );

  const add = (draft: DatabaseDraft) => {
    setDatabases((previous) => [
      ...previous,
      {
        addedAgo: "just now",
        addedBy: "You",
        id: crypto.randomUUID(),
        ...draft,
      },
    ]);
  };

  const remove = (id: string) => {
    setDatabases((previous) =>
      previous.filter((database) => database.id !== id)
    );
  };

  return (
    <PrototypeShell>
      {variant === "a" && (
        <VariantA databases={databases} onAdd={add} onRemove={remove} />
      )}
      {variant === "b" && (
        <VariantB databases={databases} onAdd={add} onRemove={remove} />
      )}
      {variant === "c" && (
        <VariantC databases={databases} onAdd={add} onRemove={remove} />
      )}
      <Suspense>
        <PrototypeSwitcher current={variant} variants={[...VARIANTS]}>
          <EmptyToggle empty={empty} />
        </PrototypeSwitcher>
      </Suspense>
    </PrototypeShell>
  );
}
