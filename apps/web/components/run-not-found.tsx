"use client";

import { ArrowLeftIcon, WarningCircleIcon } from "@phosphor-icons/react";
import { Button } from "@workspace/ui/components/button";
import Link from "next/link";

export function RunNotFound({ dashboardHref }: { dashboardHref: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <WarningCircleIcon className="size-8 text-muted-foreground" />
      <p className="text-muted-foreground text-sm">This run does not exist.</p>
      <Button
        nativeButton={false}
        render={<Link href={dashboardHref} />}
        variant="outline"
      >
        <ArrowLeftIcon />
        Back
      </Button>
    </div>
  );
}
