import { existsSync } from "node:fs";
import nodePath from "node:path";

const { dirname, join } = nodePath;

const findPackageDir = (): string => {
  let dir = process.cwd();

  for (;;) {
    if (existsSync(join(dir, "pnpm-workspace.yaml"))) {
      return join(dir, "packages", "dhis2-agent-core");
    }

    const parent = dirname(dir);

    if (parent === dir) {
      throw new Error(
        "Could not locate the workspace root (pnpm-workspace.yaml) to resolve DHIS2 agent sandbox assets."
      );
    }

    dir = parent;
  }
};

export const PACKAGE_DIR = findPackageDir();
