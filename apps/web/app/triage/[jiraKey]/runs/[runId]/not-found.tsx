import { AppShell } from "@/components/app-shell";
import { RunNotFound } from "@/components/run-not-found";

const TriageRunNotFound = () => (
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

export default TriageRunNotFound;
