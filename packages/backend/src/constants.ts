export const DHIS2_VERSIONS = [
  {
    image: "dhis2/core-dev:master",
    key: "dev",
    label: "dev",
    order: 0,
  },
  {
    image: "dhis2/core:2.43",
    key: "2.43",
    label: "2.43",
    order: 1,
  },
  {
    image: "dhis2/core:2.42",
    key: "2.42",
    label: "2.42",
    order: 2,
  },
  {
    image: "dhis2/core:2.41",
    key: "2.41",
    label: "2.41",
    order: 3,
  },
] as const;

export type Dhis2VersionKey = (typeof DHIS2_VERSIONS)[number]["key"];

export const SUPPORTED_DHIS2_VERSIONS = DHIS2_VERSIONS.map(
  (version) => version.key
) as readonly Dhis2VersionKey[];

export type SupportedDhis2Version = (typeof SUPPORTED_DHIS2_VERSIONS)[number];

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
