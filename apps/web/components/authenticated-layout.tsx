import { AuthBoundary } from "@/components/auth-boundary";
import { requireCurrentUser } from "@/lib/current-user-server";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

export const AuthenticatedLayout = async ({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: React.ReactNode;
}) => {
  await requireCurrentUser({ admin });
  await prefetch(trpc.users.currentUser.queryOptions());

  return (
    <HydrateClient>
      <AuthBoundary admin={admin}>{children}</AuthBoundary>
    </HydrateClient>
  );
};
