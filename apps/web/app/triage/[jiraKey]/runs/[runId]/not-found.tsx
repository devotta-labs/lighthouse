import { AppShell } from "@/components/app-shell";
import { RunNotFound } from "@/components/run-view";

export default function TriageRunNotFound() {
  return (
    <AppShell
      breadcrumbs={[
        { href: "/triage", label: "Lighthouse" },
        { href: "/triage", label: "Triage" },
        { label: "Run" },
      ]}
      flush
    >
      <RunNotFound dashboardHref="/triage" />
    </AppShell>
  );
}
