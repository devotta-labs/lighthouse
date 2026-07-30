export const SUPPORTED_DHIS2_VERSIONS = ["dev", "2.43", "2.42", "2.41"] as const

export type SupportedDhis2Version = (typeof SUPPORTED_DHIS2_VERSIONS)[number]

export const ALLOWED_ARTIFACT_TYPES = [
  "image/png",
  "image/jpeg",
  "image/gif",
  "video/webm",
  "video/mp4",
  "text/plain",
  "application/json",
  "application/pdf",
  "text/html",
  "text/markdown",
] as const

export type AllowedArtifactType = (typeof ALLOWED_ARTIFACT_TYPES)[number]

export const DEMO_USER = {
  name: "Factory Operator",
  email: "operator@software-factory.local",
  password: "factory-demo",
} as const
