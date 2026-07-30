export const DHIS2_ENVIRONMENTS = ["image", "source"] as const

/**
 * How DHIS2 runs in the triage sandbox.
 *
 * - `image` runs released Docker images, which is fast and matches what users
 *   install.
 * - `source` builds each version from the dhis2-core git history and runs it as
 *   a JVM process, which costs a build per version but lets the agent read the
 *   code, add log statements, attach a debugger and inspect the live JVM.
 */
export type Dhis2Environment = (typeof DHIS2_ENVIRONMENTS)[number]

export const DEFAULT_DHIS2_ENVIRONMENT: Dhis2Environment = "image"

export const DHIS2_ENVIRONMENT_VARIABLE = "TRIAGE_DHIS2_ENVIRONMENT"

export class Dhis2EnvironmentConfigurationError extends Error {
  constructor(value: string) {
    super(
      `${DHIS2_ENVIRONMENT_VARIABLE} must be one of ${DHIS2_ENVIRONMENTS.join(", ")}, got "${value}".`
    )
    this.name = "Dhis2EnvironmentConfigurationError"
  }
}

function isDhis2Environment(value: string): value is Dhis2Environment {
  return (DHIS2_ENVIRONMENTS as readonly string[]).includes(value)
}

export function resolveDhis2Environment(
  env: Readonly<Record<string, string | undefined>> = process.env
): Dhis2Environment {
  const value = env[DHIS2_ENVIRONMENT_VARIABLE]?.trim()
  if (!value) return DEFAULT_DHIS2_ENVIRONMENT
  if (!isDhis2Environment(value)) {
    throw new Dhis2EnvironmentConfigurationError(value)
  }
  return value
}

export const DHIS2_CORE_DIR = "/opt/dhis2-core"
export const DHIS2_SRC_DIR = "/opt/dhis2-src"

/**
 * Environment the sandbox needs for the selected DHIS2 environment. The source
 * environment builds with Maven, which needs JAVA_HOME, and the build and start
 * scripts read where the checkout and the worktrees live.
 */
export function dhis2SandboxEnvironment(
  environment: Dhis2Environment
): Record<string, string> {
  if (environment === "image") return {}
  return {
    JAVA_HOME: "/opt/java",
    TOMCAT_HOME: "/opt/tomcat",
    DHIS2_CORE_DIR,
    DHIS2_SRC_DIR,
  }
}
