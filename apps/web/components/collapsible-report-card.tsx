"use client";

import { CaretUpIcon } from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { type ReactNode, useId, useState } from "react";

const PANEL_TRANSITION = {
  duration: 0.26,
  ease: [0.32, 0.72, 0, 1] as const,
};

export function CollapsibleReportCard({
  children,
  status,
  title,
}: {
  children: ReactNode;
  status?: ReactNode;
  title: string;
}) {
  const [open, setOpen] = useState(true);
  const contentId = useId();

  return (
    <MotionConfig reducedMotion="user">
      <section className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <header className="flex items-center gap-2 px-4 py-3.5">
          <span className="text-muted-foreground text-xs">{title}</span>
          <span className="ml-auto flex items-center gap-2">
            {status}
            <button
              aria-controls={contentId}
              aria-expanded={open}
              aria-label={`${open ? "Collapse" : "Expand"} ${title}`}
              className="flex size-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={() => setOpen((current) => !current)}
              type="button"
            >
              <motion.span
                animate={{ rotate: open ? 0 : 180 }}
                className="flex size-3.5"
                initial={false}
                transition={PANEL_TRANSITION}
              >
                <CaretUpIcon className="size-3.5" />
              </motion.span>
            </button>
          </span>
        </header>
        <AnimatePresence initial={false}>
          {open && (
            <motion.div
              animate={{ height: "auto", opacity: 1 }}
              className="overflow-hidden"
              exit={{ height: 0, opacity: 0 }}
              id={contentId}
              initial={{ height: 0, opacity: 0 }}
              transition={PANEL_TRANSITION}
            >
              {children}
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </MotionConfig>
  );
}
