const LOCAL_ONLY_PREFIXES = ["/api", "/login"];

/**
 * Returns the path only when it is a safe in-app destination: single leading
 * slash, and not pointing back at the auth or API routes (which would loop or
 * break the post-login navigation).
 */
export function safeRedirectPath(
  value: string | null | undefined
): string | undefined {
  if (!value?.startsWith("/") || value.startsWith("//")) {
    return;
  }
  if (
    LOCAL_ONLY_PREFIXES.some(
      (prefix) =>
        value === prefix ||
        value.startsWith(`${prefix}/`) ||
        value.startsWith(`${prefix}?`)
    )
  ) {
    return;
  }
  return value;
}

export function loginUrl(redirectTo: string | null | undefined): string {
  const safe = safeRedirectPath(redirectTo);
  return safe ? `/login?redirectTo=${encodeURIComponent(safe)}` : "/login";
}
