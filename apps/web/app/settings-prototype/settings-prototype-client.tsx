"use client";

import { Suspense, useState } from "react";
import {
  DATABASES,
  type DatabaseDraft,
  type PrototypeDatabase,
} from "./fixture";
import { type NavPlacement, PrototypeShell } from "./prototype-shell";
import { PrototypeSwitcher } from "./prototype-switcher";
import { EmptyToggle, NavToggle } from "./toggles";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";
import { VARIANTS, type VariantKey } from "./variants";

export function SettingsPrototype({
  empty,
  nav,
  variant,
}: {
  empty: boolean;
  nav: NavPlacement;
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
    <PrototypeShell nav={nav}>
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
          <div className="flex items-center gap-2">
            <EmptyToggle empty={empty} />
            <NavToggle nav={nav} />
          </div>
        </PrototypeSwitcher>
      </Suspense>
    </PrototypeShell>
  );
}
