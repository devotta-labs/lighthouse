import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import {
  PeopleManagement,
  PeopleManagementSkeleton,
} from "@/components/people-management";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const PeopleManagementLoader = async () => {
  await prefetch(trpc.users.people.queryOptions());

  return (
    <HydrateClient>
      <PeopleManagement />
    </HydrateClient>
  );
};

const AdminUsersPage = () => (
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

export default AdminUsersPage;
