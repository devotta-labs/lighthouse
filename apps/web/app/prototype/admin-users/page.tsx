import { AppShell } from "@/components/app-shell";
import { PrototypeSwitcher } from "@/components/prototype-switcher";
import { AdminUsersPrototype } from "./admin-users-prototype";

const VARIANTS = [
  { key: "A", name: "Table & dialog" },
  { key: "B", name: "Master–detail" },
  { key: "C", name: "Settings stack" },
];

export default async function AdminUsersPrototypePage({
  searchParams,
}: {
  searchParams: Promise<{ variant?: string }>;
}) {
  const { variant } = await searchParams;
  const current = VARIANTS.some((v) => v.key === variant)
    ? (variant as string)
    : "A";

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { label: "Admin" },
        { label: "Users (prototype)" },
      ]}
    >
      <AdminUsersPrototype variant={current} />
      <PrototypeSwitcher current={current} variants={VARIANTS} />
    </AppShell>
  );
}
