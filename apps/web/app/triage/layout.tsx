import { requireTriagePageAuthentication } from "@/lib/triage/auth";

export default async function TriageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireTriagePageAuthentication();
  return children;
}
