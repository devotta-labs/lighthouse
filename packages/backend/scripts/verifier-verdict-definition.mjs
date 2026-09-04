import { Migrations } from "@convex-dev/migrations";
import { v } from "convex/values";

import { components } from "../convex/_generated/api.js";
import { migrateVerifierVerdict } from "./verifier-verdict-data.mjs";

export function acceptLegacyVerdicts(verdict) {
  return v.union(
    verdict,
    verdict.omit("relatedItems").extend({
      duplicateCandidates: v.array(
        verdict.fields.relatedItems.element.omit("relation", "source").extend({
          source: v.union(v.literal("jira"), v.literal("community")),
        })
      ),
    })
  );
}

export function defineVerifierVerdictMigration() {
  const migrations = new Migrations(components.migrations);
  return migrations.define({
    table: "triageRuns",
    batchSize: 50,
    migrateOne: (_ctx, run) => {
      const verifierVerdict = migrateVerifierVerdict(run.verifierVerdict);
      if (verifierVerdict) {
        return { verifierVerdict };
      }
    },
  });
}
