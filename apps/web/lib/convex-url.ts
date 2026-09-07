export function getConvexUrl(): string {
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_CONVEX_URL is missing. Run pnpm convex init and configure apps/web/.env.local."
    );
  }
  return url;
}

export function getConvexSiteUrl(): string {
  const url = process.env.NEXT_PUBLIC_CONVEX_SITE_URL;
  if (!url) {
    throw new Error(
      "NEXT_PUBLIC_CONVEX_SITE_URL is missing. Run pnpm convex init and configure apps/web/.env.local."
    );
  }
  return url;
}
