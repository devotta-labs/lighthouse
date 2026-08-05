"use client";

import { CircleNotchIcon } from "@phosphor-icons/react";
import { Authenticated, AuthLoading, Unauthenticated } from "convex/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

function AuthPending() {
  return (
    <div
      aria-live="polite"
      className="flex min-h-svh items-center justify-center"
      role="status"
    >
      <CircleNotchIcon
        aria-hidden
        className="size-9 text-muted-foreground motion-safe:animate-spin"
      />
      <span className="sr-only">Signing you in</span>
    </div>
  );
}

function RedirectToLogin() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/login");
  }, [router]);

  return <AuthPending />;
}

export function AuthBoundary({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AuthLoading>
        <AuthPending />
      </AuthLoading>
      <Unauthenticated>
        <RedirectToLogin />
      </Unauthenticated>
      <Authenticated>{children}</Authenticated>
    </>
  );
}
