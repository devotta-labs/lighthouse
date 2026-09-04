# Verifier verdict migration

This rollout follows Convex's [widen, migrate, narrow workflow](https://github.com/get-convex/migrations).
It requires two deployments. Merge PR #101 when no triage workflows are queued
or running, and avoid starting new workflows until deployment completes.

## First deployment: migrate automatically

The stored verdict validator temporarily accepts both `duplicateCandidates` and
`relatedItems`. New submissions accept only `relatedItems`; queries convert old
records while the migration is in progress.

Vercel runs the normal frontend build and Convex deployment, then calls
`convex run migrations:runVerifierMigration --prod`. That internal action performs
a component dry run and calls the component's `runToCompletion` helper. The
migration in `convex/migrations.ts` preserves existing verdict fields and converts
each duplicate candidate into a related item with relation `potential_duplicate`.
The component handles batches and checkpoints; already migrated records are skipped.

If migration fails, the build fails and the widened schema remains usable.
Redeploy to resume from the component checkpoint. No source files are generated
or rewritten during deployment. Preview builds do not migrate production.

## Second deployment: remove temporary support

After the migration succeeds, a follow-up cleanup should:

- Replace `storedVerifierVerdict` with `verifierVerdict` on `triageRuns`, and remove
  the temporary validator.
- Remove `readVerifierVerdict` and return saved verdicts directly.
- Remove `verifierRelatedItems`, `runVerifierMigration`, and the post-deploy
  migration command.

Convex validates the strict schema against saved data before accepting that
cleanup deployment. This is the final check that no old verdicts remain.
The reusable migrations component can stay for future migrations.
