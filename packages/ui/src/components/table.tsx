"use client";

import { cn } from "@workspace/ui/lib/utils";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type * as React from "react";

const tableCellAppearance = cva("", {
  variants: {
    appearance: {
      heading: "font-medium",
      muted: "text-muted-foreground text-xs",
      numeric: "text-muted-foreground text-xs tabular-nums",
      empty: "text-muted-foreground py-8 text-sm",
    },
  },
});

const Table = ({ className, ...props }: React.ComponentProps<"table">) => (
  <div className="relative w-full overflow-x-auto" data-slot="table-container">
    <table
      className={cn("w-full caption-bottom text-xs", className)}
      data-slot="table"
      {...props}
    />
  </div>
);

const TableHeader = ({
  className,
  ...props
}: React.ComponentProps<"thead">) => (
  <thead
    className={cn("[&_tr]:border-b", className)}
    data-slot="table-header"
    {...props}
  />
);

const TableBody = ({ className, ...props }: React.ComponentProps<"tbody">) => (
  <tbody
    className={cn("[&_tr:last-child]:border-0", className)}
    data-slot="table-body"
    {...props}
  />
);

const TableRow = ({ className, ...props }: React.ComponentProps<"tr">) => (
  <tr
    className={cn(
      "hover:bg-muted/50 has-aria-expanded:bg-muted/50 data-[state=selected]:bg-muted border-b transition-colors",
      className
    )}
    data-slot="table-row"
    {...props}
  />
);

const TableHead = ({ className, ...props }: React.ComponentProps<"th">) => (
  <th
    className={cn(
      "text-foreground h-10 px-2 text-left align-middle font-medium whitespace-nowrap [&:has([role=checkbox])]:pr-0",
      className
    )}
    data-slot="table-head"
    {...props}
  />
);

const TableCell = ({
  appearance,
  className,
  ...props
}: React.ComponentProps<"td"> & VariantProps<typeof tableCellAppearance>) => (
  <td
    className={cn(
      "p-2 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
      tableCellAppearance({ appearance }),
      className
    )}
    data-slot="table-cell"
    {...props}
  />
);

export { Table, TableBody, TableCell, TableHead, TableHeader, TableRow };
