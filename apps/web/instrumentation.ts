export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs" || process.env.VERCEL) {
    return;
  }

  const { startLocalCron } = await import("@/lib/local-cron");

  startLocalCron();
};
