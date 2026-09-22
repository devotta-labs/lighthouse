import { CRON_JOBS, isCronJobName } from "@/lib/cron";

export const maxDuration = 300;

export const GET = async (
  request: Request,
  { params }: { params: Promise<{ job: string }> }
) => {
  const secret = process.env.CRON_SECRET;

  if (!secret || request.headers.get("Authorization") !== `Bearer ${secret}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const { job } = await params;

  if (!isCronJobName(job)) {
    return new Response("Not found", { status: 404 });
  }

  await CRON_JOBS[job]();

  return Response.json({ ok: true });
};
