import { AppShell } from "@/components/app-shell";
import { PeopleManagement } from "@/components/people-management";

export default function AdminUsersPage() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { label: "People" },
      ]}
    >
      <PeopleManagement />
    </AppShell>
  );
}
