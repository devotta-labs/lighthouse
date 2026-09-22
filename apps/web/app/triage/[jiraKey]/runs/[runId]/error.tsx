"use client";

import {
  ArrowCounterClockwiseIcon,
  ArrowLeftIcon,
  WarningCircleIcon,
} from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";

import { AppShell } from "@/components/app-shell";

const TriageRunError = ({
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) => (
  <AppShell
    breadcrumbs={[
      { href: "/triage", label: "Lighthouse" },
      { href: "/triage", label: "Triage" },
      { label: "Run" },
    ]}
    flush
  >
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <WarningCircleIcon className="text-destructive size-8" />
      <p className="text-sm font-medium">We couldn’t load this run.</p>
      <p className="text-muted-foreground text-sm">
        The problem may be temporary. Try loading the run again.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={unstable_retry}>
          <ArrowCounterClockwiseIcon />
          Try again
        </Button>
        <Button
          nativeButton={false}
          render={<Link href="/triage" />}
          variant="outline"
        >
          <ArrowLeftIcon />
          Back to triage
        </Button>
      </div>
    </div>
  </AppShell>
);

export default TriageRunError;
