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

export const SettingsNav = ({ active }: { active: SettingsSection }) => (
  <nav aria-label="Settings sections" className="flex flex-col gap-0.5">
    {SECTIONS.map((section) =>
      section.href ? (
        <Link
          className={cn(
            "border-l-2 px-3 py-1.5 text-sm",
            active === section.key
              ? "border-foreground bg-accent/50 font-medium"
              : "text-muted-foreground hover:text-foreground border-transparent"
          )}
          href={section.href}
          key={section.key}
        >
          {section.label}
        </Link>
      ) : (
        <span
          className="text-muted-foreground border-l-2 border-transparent px-3 py-1.5 text-sm"
          key={section.key}
        >
          {section.label}
        </span>
      )
    )}
  </nav>
);
