import { api } from "@workspace/backend/convex/_generated/api";
import { Suspense } from "react";
import { AppShell } from "@/components/app-shell";
import {
  PeopleManagement,
  PeopleManagementSkeleton,
} from "@/components/people-management";
import { preloadAuthQuery } from "@/lib/auth-server";

export default function AdminUsersPage() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "People" },
      ]}
    >
      <Suspense fallback={<PeopleManagementSkeleton />}>
        <PeopleManagementLoader />
      </Suspense>
    </AppShell>
  );
}

async function PeopleManagementLoader() {
  const preloadedPeople = await preloadAuthQuery(api.users.people, {});
  return <PeopleManagement preloadedPeople={preloadedPeople} />;
}
