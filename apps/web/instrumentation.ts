export const register = async () => {
  if (process.env.NEXT_RUNTIME !== "nodejs") {
    return;
  }

  const [{ setWorld }, { createWorkflowWorld }, { startCronScheduler }] =
    await Promise.all([
      import("workflow/runtime"),
      import("@workspace/backend/workflow-world"),
      import("@/lib/cron-scheduler"),
    ]);

  const world = createWorkflowWorld();
  setWorld(world);
  await world.start();

  startCronScheduler();
};
