import { api } from "@workspace/backend/convex/_generated/api";
import { AppShell } from "@/components/app-shell";
import { PeopleManagement } from "@/components/people-management";
import { preloadAuthQuery } from "@/lib/auth-server";

export default async function AdminUsersPage() {
  const preloadedPeople = await preloadAuthQuery(api.users.people, {});

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "People" },
      ]}
    >
      <PeopleManagement preloadedPeople={preloadedPeople} />
    </AppShell>
  );
}
