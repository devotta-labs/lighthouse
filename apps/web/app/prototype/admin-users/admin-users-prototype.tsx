"use client";

import { useAdminUsersMock } from "./mock-users";
import { VariantA } from "./variant-a";
import { VariantB } from "./variant-b";
import { VariantC } from "./variant-c";

export function AdminUsersPrototype({ variant }: { variant: string }) {
  const mock = useAdminUsersMock();

  if (variant === "B") {
    return <VariantB mock={mock} />;
  }
  if (variant === "C") {
    return <VariantC mock={mock} />;
  }
  return <VariantA mock={mock} />;
}
