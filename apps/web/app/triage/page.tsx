import { TrayArrowDownIcon } from "@phosphor-icons/react/dist/ssr";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";
import { AppShell } from "@/components/app-shell";
import { TriageBoard } from "@/components/triage-board";
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability";

export default async function TriagePage() {
  const codexAvailability = await getExecutionHarnessAvailability("codex");

  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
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
          <TriageBoard isCodexConfigured={codexAvailability.available} />
        </div>
      </div>
    </AppShell>
  );
}
