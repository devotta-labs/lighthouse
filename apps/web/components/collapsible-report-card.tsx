"use client";

import { CaretUpIcon } from "@phosphor-icons/react";
import { AnimatePresence, MotionConfig, m } from "motion/react";
import type { ReactNode } from "react";
import { useId, useState } from "react";

const PANEL_TRANSITION = {
  duration: 0.26,
  ease: [0.32, 0.72, 0, 1] as const,
};

export const CollapsibleReportCard = ({
  children,
  status,
  title,
}: {
  children: ReactNode;
  status?: ReactNode;
  title: string;
}) => {
  const [open, setOpen] = useState(true);
  const contentId = useId();

  return (
    <MotionConfig reducedMotion="user">
      <section className="bg-card overflow-hidden rounded-xl border shadow-xs">
        <header className="flex items-center gap-2 px-4 py-3.5">
          <span className="text-muted-foreground text-xs">{title}</span>
          <span className="ml-auto flex items-center gap-2">
            {status}
            <button
              aria-controls={contentId}
              aria-expanded={open}
              aria-label={`${open ? "Collapse" : "Expand"} ${title}`}
              className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring flex size-6 items-center justify-center rounded-md transition-colors focus-visible:ring-2 focus-visible:outline-none"
              onClick={() => setOpen((current) => !current)}
              type="button"
            >
              <m.span
                animate={{ rotate: open ? 0 : 180 }}
                className="flex size-3.5"
                initial={false}
                transition={PANEL_TRANSITION}
              >
                <CaretUpIcon className="size-3.5" />
              </m.span>
            </button>
          </span>
        </header>
        <AnimatePresence initial={false}>
          {open && (
            <m.div
              layout
              animate={{ opacity: 1 }}
              className="overflow-hidden"
              exit={{ opacity: 0 }}
              id={contentId}
              initial={{ opacity: 0 }}
              transition={PANEL_TRANSITION}
            >
              {children}
            </m.div>
          )}
        </AnimatePresence>
      </section>
    </MotionConfig>
  );
};
