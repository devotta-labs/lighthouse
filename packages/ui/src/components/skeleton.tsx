import { cn } from "@workspace/ui/lib/utils";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";

const skeletonAppearance = cva("", {
  variants: { appearance: { square: "rounded-none", rounded: "rounded-md" } },
});

const Skeleton = ({
  appearance,
  className,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof skeletonAppearance>) => (
  <div
    className={cn(
      "bg-muted animate-pulse rounded-none",
      skeletonAppearance({ appearance }),
      className
    )}
    data-slot="skeleton"
    {...props}
  />
);

export { Skeleton };
