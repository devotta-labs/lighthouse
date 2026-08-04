"use client";

import { convexAction, convexQuery } from "@convex-dev/react-query";
import { useQuery } from "@tanstack/react-query";
import { api } from "@workspace/backend/convex/_generated/api";

import { DashboardPrototypeView } from "@/components/dashboard-prototype/dashboard-prototype-view";

const JIRA_META_STALE_MS = 5 * 60 * 1000;

export function DashboardPrototype({ jiraKey }: { jiraKey: string }) {
  const { data, isPending } = useQuery(
    convexQuery(api.prototype.dashboardData, { jiraKey })
  );
  const { data: jiraMeta } = useQuery({
    ...convexAction(api.jira.issueMetadata, { jiraKey }),
    enabled: data !== undefined && data !== null,
    staleTime: JIRA_META_STALE_MS,
  });

  if (isPending) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground text-xs">
        Loading…
      </div>
    );
  }
  if (data === null || data === undefined) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 text-center">
        <p className="font-medium text-sm">Unknown ticket</p>
        <p className="text-muted-foreground text-xs">
          No ticket with key <span className="font-mono">{jiraKey}</span> has
          been imported.
        </p>
      </div>
    );
  }
  return <DashboardPrototypeView data={data} jiraMeta={jiraMeta} />;
}
