import { TrayArrowDownIcon } from "@phosphor-icons/react/dist/ssr";
import { api } from "@workspace/backend/convex/_generated/api";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { TriageBoard } from "@/components/triage-board";
import { preloadAuthQuery } from "@/lib/auth-server";

export default async function TriagePage() {
  const preloadedTickets = await preloadAuthQuery(api.tickets.board, {});

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { label: "Triage" },
      ]}
    >
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="font-semibold text-lg">Triage board</h1>
          <Button nativeButton={false} render={<Link href="/triage/import" />}>
            <TrayArrowDownIcon />
            Import
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <TriageBoard preloadedTickets={preloadedTickets} />
        </div>
      </div>
    </AppShell>
  );
}
