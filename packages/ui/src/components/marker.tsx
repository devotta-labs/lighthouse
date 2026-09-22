import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { cn } from "@workspace/ui/lib/utils";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type * as React from "react";

const markerContentAppearance = cva("", {
  variants: { appearance: { pending: "shimmer" } },
});

const markerAppearance = cva("", {
  variants: { appearance: { destructive: "text-destructive" } },
});

const markerVariants = cva(
  "group/marker text-muted-foreground [a]:hover:text-foreground relative flex min-h-4 w-full items-center gap-2 text-left text-xs [&_svg:not([class*='size-'])]:size-3.5 [a]:underline [a]:underline-offset-3",
  {
    variants: {
      variant: {
        border: "border-border border-b pb-2",
        default: "",
        separator:
          "before:bg-border after:bg-border before:mr-1 before:h-px before:min-w-0 before:flex-1 after:ml-1 after:h-px after:min-w-0 after:flex-1",
      },
    },
  }
);

const Marker = ({
  appearance,
  className,
  variant = "default",
  render,
  ...props
}: (useRender.ComponentProps<"div"> & VariantProps<typeof markerVariants>) &
  VariantProps<typeof markerAppearance>) =>
  useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(
      {
        className: cn(
          markerAppearance({ appearance }),
          markerVariants({ className, variant })
        ),
      },
      props
    ),
    render,
    state: {
      slot: "marker",
      variant,
    },
  });

const MarkerIcon = ({ className, ...props }: React.ComponentProps<"span">) => (
  <span
    aria-hidden="true"
    className={cn(
      "size-3.5 shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
      className
    )}
    data-slot="marker-icon"
    {...props}
  />
);

const MarkerContent = ({
  appearance,
  className,
  ...props
}: React.ComponentProps<"span"> &
  VariantProps<typeof markerContentAppearance>) => (
  <span
    className={cn(
      "*:[a]:hover:text-foreground min-w-0 wrap-break-word group-data-[variant=separator]/marker:flex-none group-data-[variant=separator]/marker:text-center *:[a]:underline *:[a]:underline-offset-3",
      markerContentAppearance({ appearance }),
      className
    )}
    data-slot="marker-content"
    {...props}
  />
);

export { Marker, MarkerContent, MarkerIcon };
