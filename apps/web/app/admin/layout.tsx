import { requireAdminPageAuthentication } from "@/lib/admin/auth";

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireAdminPageAuthentication();
  return children;
}
