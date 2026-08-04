import { AppShell } from "@/components/app-shell";
import { ImportTable } from "@/components/import-table";

export default function ImportPage() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Software Factory" },
        { href: "/triage", label: "Triage" },
        { label: "Import" },
      ]}
    >
      <div className="flex h-full flex-col gap-3">
        <div>
          <h1 className="font-semibold text-lg">Import tickets</h1>
          <p className="text-muted-foreground text-sm">
            Search DHIS2 Jira and import tickets to the triage board.
          </p>
        </div>
        <div className="min-h-0 flex-1">
          <ImportTable />
        </div>
      </div>
    </AppShell>
  );
}
