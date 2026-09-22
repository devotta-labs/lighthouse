"use client";

import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

const Label = ({
  className,
  htmlFor,
  ...props
}: React.ComponentProps<"label">) => (
  <label
    className={cn(
      "flex items-center gap-2 text-xs leading-none select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
      className
    )}
    htmlFor={htmlFor}
    data-slot="label"
    {...props}
  />
);

export { Label };
