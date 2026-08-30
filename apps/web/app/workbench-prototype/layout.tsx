import { AuthBoundary } from "@/components/auth-boundary";
import { requireTriagePageAuthentication } from "@/lib/triage/auth";

export default async function WorkbenchPrototypeLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireTriagePageAuthentication();
  return <AuthBoundary>{children}</AuthBoundary>;
}
