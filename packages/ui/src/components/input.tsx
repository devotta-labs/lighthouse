import { Input as InputPrimitive } from "@base-ui/react/input";
import { cn } from "@workspace/ui/lib/utils";
import type { VariantProps } from "class-variance-authority";
import { cva } from "class-variance-authority";
import type * as React from "react";

const inputAppearance = cva("", {
  variants: {
    appearance: {
      onboarding: "text-sm md:text-sm",
      responsive: "text-base md:text-xs",
      code: "font-mono",
    },
  },
});

const Input = ({
  appearance,
  className,
  type,
  ...props
}: React.ComponentProps<"input"> & VariantProps<typeof inputAppearance>) => (
  <InputPrimitive
    className={cn(
      "border-input file:text-foreground placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 dark:disabled:bg-input/80 h-8 w-full min-w-0 rounded-none border bg-transparent px-2.5 py-1 text-xs transition-colors outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-xs file:font-medium focus-visible:ring-1 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:ring-1 md:text-xs",
      inputAppearance({ appearance }),
      className
    )}
    data-slot="input"
    type={type}
    {...props}
  />
);

export { Input };
