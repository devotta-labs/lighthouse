"use client";

import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";
import { Streamdown } from "streamdown";

import "streamdown/styles.css";

const Response = ({
  className,
  appearance = "default",
  ...props
}: React.ComponentProps<typeof Streamdown> & {
  appearance?: "default" | "report" | "detail";
}) => (
  <div className="min-w-0" data-slot="response">
    <Streamdown
      className={cn(
        "min-w-0 text-sm leading-relaxed wrap-break-word",
        "[&_:is(h1,h2,h3,h4,h5,h6)]:mt-4 [&_:is(h1,h2,h3,h4,h5,h6)]:mb-2 [&_:is(h1,h2,h3,h4,h5,h6):first-child]:mt-0",
        "[&_:is(h3,h4,h5,h6)]:text-sm [&_h1]:text-lg [&_h2]:text-base",
        "[&_:is(ol,ul)]:my-2 [&_li]:py-0.5 [&_p]:my-2 [&_p:first-child]:mt-0 [&_p:last-child]:mb-0",
        "[&_code]:text-xs [&_pre]:text-xs [&_table]:text-xs",
        appearance !== "default" &&
          "text-foreground/80 [&_:is(h1,h2,h3,h4,h5,h6,strong)]:text-foreground [&_code]:text-foreground/90",
        appearance === "detail" && "text-xs",
        className
      )}
      lineNumbers={false}
      {...props}
    />
  </div>
);

export { Response };
