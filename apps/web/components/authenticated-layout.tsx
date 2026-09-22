import { AuthBoundary } from "@/components/auth-boundary";
import {
  preloadCurrentUser,
  requireCurrentUser,
} from "@/lib/current-user-server";

export const AuthenticatedLayout = async ({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: React.ReactNode;
}) => {
  await requireCurrentUser({ admin });
  const preloadedCurrentUser = await preloadCurrentUser();

  return (
    <AuthBoundary admin={admin} preloadedCurrentUser={preloadedCurrentUser}>
      {children}
    </AuthBoundary>
  );
};
