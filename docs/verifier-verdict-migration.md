# Verifier verdict migration

PR #101 replaces `duplicateCandidates` with `relatedItems`. Merge when no triage
runs are queued or running, and avoid starting new runs until the production
deployment finishes. No manual database command is needed.

## Production deployment

The Vercel production build uses `convex deploy --cmd` to perform these steps:

1. Build the frontend against the final, new-only schema. A build failure leaves
   the database untouched.
2. Audit saved verdicts in pages of 50. If no old verdicts remain, continue with
   the normal final deployment without installing migration support. If a prior
   deployment left the migration endpoint installed, first resume and wait for
   the component worker to complete.
3. Refuse the migration if a triage run is queued or running.
4. Temporarily deploy a schema that accepts both verdict shapes and permits only
   completed triage runs. Schema validation rejects a run that started after the
   preflight check, and prevents new starts through either the UI or Harbor while
   migration is in progress. No runs are cancelled or deleted.
5. Run the `@convex-dev/migrations` component dry run (one batch with its changes
   rolled back), then start or resume the managed migration and wait for success.
   The component handles batching, checkpoints, and retries. Each duplicate
   candidate becomes a related item with relation `potential_duplicate`; evidence,
   confidence, source links, and gate outcomes are preserved. Records already
   using `relatedItems` are skipped.
6. Audit every page again and require zero old verdicts.
7. Restore the final source files. The outer Convex deployment publishes the
   strict new-only schema and removes the temporary migration endpoint and its
   bundled conversion code. New triage runs are allowed again.

The short transitional deployment disables TypeScript checking and code generation
because its stored-data type temporarily includes old verdicts that the final
application deliberately does not read. Schema validation remains enabled for
both deployments. The final deployment runs the normal checks and code generation.

Preview builds do not migrate or deploy the production database. The production
build requires the existing production `CONVEX_DEPLOY_KEY`; nested CLI commands
use the same key. No credentials are written into generated files.

## If deployment fails

- If runs are active, let them finish and redeploy.
- If the transitional schema deployment fails validation, it does not publish
  the schema or migrate records. Check for newly queued or running triage runs.
- If conversion or the final deployment fails after the transitional deployment,
  new triage starts remain blocked. Fix the build problem and redeploy the same
  PR; the component resumes from its checkpoint and already converted verdicts
  are skipped. A missing, failed, or timed-out status prevents the final deploy.
- Local source files are restored even when migration fails. Do not roll back to
  the old-only application after records have been converted; finish this deployment.

The application has no legacy validator, fallback reader, or normalization helper
after a successful deployment. The scripts under `packages/backend/scripts/`
are deployment-only migration tooling. Once all production environments have
completed this rollout, the deployment hook and verifier-specific scripts/tests
can be removed and the previous frontend build command restored in
`apps/web/vercel.json`. The reusable migrations component retains only migration
progress/history; it does not retain the old verifier schema. No further data
migration or schema cleanup is needed.
