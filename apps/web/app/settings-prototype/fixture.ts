export interface DatabaseDraft {
  baseVersion: string;
  dumpUrl: string;
  name: string;
}

export type PrototypeDatabase = DatabaseDraft & {
  addedAgo: string;
  addedBy: string;
  id: string;
};

export const BASE_VERSIONS = [
  "2.43.1",
  "2.43.0",
  "2.42.5",
  "2.42.0",
  "2.41.4",
] as const;

export const DATABASES: PrototypeDatabase[] = [
  {
    addedAgo: "5 days ago",
    addedBy: "Eirik Haugstulen",
    baseVersion: "2.43.0",
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.43/dhis2-db-sierra-leone.sql.gz",
    id: "sl-243",
    name: "Sierra Leone demo (2.43)",
  },
  {
    addedAgo: "2 weeks ago",
    addedBy: "Nora Berg",
    baseVersion: "2.42.0",
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.42/dhis2-db-sierra-leone.sql.gz",
    id: "sl-242",
    name: "Sierra Leone demo (2.42)",
  },
  {
    addedAgo: "2 weeks ago",
    addedBy: "Nora Berg",
    baseVersion: "2.41.4",
    dumpUrl:
      "https://databases.dhis2.org/sierra-leone/2.41/dhis2-db-sierra-leone.sql.gz",
    id: "sl-241",
    name: "Sierra Leone demo (2.41)",
  },
  {
    addedAgo: "yesterday",
    addedBy: "Jonas Lie",
    baseVersion: "2.42.5",
    dumpUrl: "https://databases.dhis2.org/climate/laos/2.42/laos.sql.gz",
    id: "laos-climate",
    name: "Laos climate",
  },
];
