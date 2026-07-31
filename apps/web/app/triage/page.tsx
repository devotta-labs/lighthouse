import Link from "next/link"
import { TrayArrowDownIcon } from "@phosphor-icons/react/dist/ssr"

import { AppShell } from "@/components/app-shell"
import { TriageBoard } from "@/components/triage-board"
import { getExecutionHarnessAvailability } from "@/lib/triage/harness-availability"
import { Button } from "@workspace/ui/components/button"

export default async function TriagePage() {
  const codexAvailability = await getExecutionHarnessAvailability("codex")

  return (
    <AppShell
      breadcrumbs={[
        { label: "Software Factory", href: "/triage" },
        { label: "Triage" },
      ]}
    >
      <div className="flex h-full flex-col gap-3">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-semibold">Triage board</h1>
          <Button render={<Link href="/triage/import" />} nativeButton={false}>
            <TrayArrowDownIcon />
            Import
          </Button>
        </div>
        <div className="min-h-0 flex-1">
          <TriageBoard isCodexConfigured={codexAvailability.available} />
        </div>
      </div>
    </AppShell>
  )
}
