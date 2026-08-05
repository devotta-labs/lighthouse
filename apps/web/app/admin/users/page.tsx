import { AppShell } from "@/components/app-shell";
import { PeopleManagement } from "@/components/people-management";

export default function AdminUsersPage() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "People" },
      ]}
    >
      <PeopleManagement />
    </AppShell>
  );
}
