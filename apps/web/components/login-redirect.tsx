"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { loginUrl } from "@/lib/auth-redirect";

/**
 * Server components can't see the request URL, so they render this instead of
 * `redirect("/login")` — the browser still holds the attempted page, which is
 * preserved as the post-login target.
 */
export function LoginRedirect() {
  const router = useRouter();
  useEffect(() => {
    router.replace(
      loginUrl(`${window.location.pathname}${window.location.search}`)
    );
  }, [router]);
  return null;
}
