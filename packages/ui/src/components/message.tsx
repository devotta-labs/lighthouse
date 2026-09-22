import { cn } from "@workspace/ui/lib/utils";
import type * as React from "react";

const Message = ({
  className,
  align = "start",
  ...props
}: React.ComponentProps<"div"> & { align?: "start" | "end" }) => (
  <div
    className={cn(
      "group/message relative flex w-full min-w-0 gap-1.5 text-xs data-[align=end]:flex-row-reverse",
      className
    )}
    data-align={align}
    data-slot="message"
    {...props}
  />
);

const MessageContent = ({
  className,
  ...props
}: React.ComponentProps<"div">) => (
  <div
    className={cn(
      "flex w-full min-w-0 flex-col gap-2 wrap-break-word group-data-[align=end]/message:*:data-slot:self-end",
      className
    )}
    data-slot="message-content"
    {...props}
  />
);

export { Message, MessageContent };
