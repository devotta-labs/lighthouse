import { AuthBoundary } from "@/components/auth-boundary";
import { LoginRedirect } from "@/components/login-redirect";
import {
  getCurrentUser,
  preloadCurrentUser,
  requireCurrentUser,
} from "@/lib/current-user-server";

export async function AuthenticatedLayout({
  admin = false,
  children,
}: {
  admin?: boolean;
  children: React.ReactNode;
}) {
  if (!(await getCurrentUser())) {
    return <LoginRedirect />;
  }
  await requireCurrentUser({ admin });
  const preloadedCurrentUser = await preloadCurrentUser();

  return (
    <AuthBoundary admin={admin} preloadedCurrentUser={preloadedCurrentUser}>
      {children}
    </AuthBoundary>
  );
}
