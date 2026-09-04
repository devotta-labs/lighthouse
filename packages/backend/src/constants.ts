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
] as const;

export type AllowedArtifactType = (typeof ALLOWED_ARTIFACT_TYPES)[number];

export const DEVELOPMENT_SEED_USER = {
  email: "admin@dhis2.org",
  name: "Admin",
  password: "district",
} as const;
