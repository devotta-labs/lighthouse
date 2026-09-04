import { AuthBoundary } from "@/components/auth-boundary";
import { requireAdminPageAuthentication } from "@/lib/admin/auth";

export default async function SettingsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPageAuthentication();
  return <AuthBoundary>{children}</AuthBoundary>;
}
