import { AppShell } from "@/components/app-shell";
import { ImportTable } from "@/components/import-table";

const ImportPage = () => (
  <AppShell
    breadcrumbs={[
      { href: "/triage", label: "Lighthouse" },
      { href: "/triage", label: "Triage" },
      { label: "Import" },
    ]}
  >
    <div className="flex h-full flex-col gap-3">
      <div>
        <h1 className="text-lg font-semibold">Import tickets</h1>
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

export default ImportPage;
