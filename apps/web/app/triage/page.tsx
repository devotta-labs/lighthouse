import { TrayArrowDownIcon } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";
import { Suspense } from "react";

import { AppShell } from "@/components/app-shell";
import { TriageBoard, TriageBoardSkeleton } from "@/components/triage-board";
import { HydrateClient } from "@/lib/trpc/hydrate-client";
import { prefetch, trpc } from "@/lib/trpc/server";

const TriageBoardLoader = async () => {
  await prefetch(trpc.tickets.board.queryOptions());

  return (
    <HydrateClient>
      <TriageBoard />
    </HydrateClient>
  );
};

const TriagePage = () => (
  <AppShell
    breadcrumbs={[
      { href: "/triage", label: "Lighthouse" },
      { label: "Triage" },
    ]}
  >
    <div className="flex h-full flex-col gap-3">
      <div className="flex items-center justify-between">
        <h1 className="text-lg font-semibold">Triage board</h1>
        <Button nativeButton={false} render={<Link href="/triage/import" />}>
          <TrayArrowDownIcon />
          Import
        </Button>
      </div>
      <div className="min-h-0 flex-1">
        <Suspense fallback={<TriageBoardSkeleton />}>
          <TriageBoardLoader />
        </Suspense>
      </div>
    </div>
  </AppShell>
);

export default TriagePage;
