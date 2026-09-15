import { cn } from "@workspace/ui/lib/utils";
import Link from "next/link";

export type SettingsSection = "databases" | "harnesses";

const SECTIONS: {
  href?: string;
  key: SettingsSection | "sandboxes";
  label: string;
}[] = [
  { href: "/settings", key: "databases", label: "Databases" },
  { href: "/settings/harnesses", key: "harnesses", label: "Harnesses" },
  { key: "sandboxes", label: "Sandboxes" },
];

export function SettingsNav({ active }: { active: SettingsSection }) {
  return (
    <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
      {SECTIONS.map((section) =>
        section.href ? (
          <Link
            className={cn(
              "border-l-2 px-3 py-1.5 text-sm",
              active === section.key
                ? "border-foreground bg-accent/50 font-medium"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
            href={section.href}
            key={section.key}
          >
            {section.label}
          </Link>
        ) : (
          <span
            className="border-transparent border-l-2 px-3 py-1.5 text-muted-foreground text-sm"
            key={section.key}
          >
            {section.label}
          </span>
        )
      )}
    </nav>
  );
}
