# DHIS2 triage dataset

This directory is the tracked Harbor local dataset. Each immediate child
directory is one self-contained evaluation task.

To add a case, copy a comparable task directory, update `instruction.md`,
`task.toml`, `tests/expected.json`, and compose the applicable graders in
`tests/grader.ts`. Then run `pnpm graders:build` from
`packages/harbor-evals`. Commit the TypeScript source; `grader.mjs` is a
gitignored build artifact created before Harbor runs.

Every grader returns a score from 0 to 100. Boolean criteria return either
0 or 100; the suite combines component percentages using their explicit
weights. Workflow completion gates the final reward.

## Versions under test

- 2.44 (dev)
- 2.43
- 2.42
- 2.41

## Dataset conventions

- Standard matrix is dev plus the last three supported majors. 2.40 reached end of support and is excluded (per Lina Zubyte on DHIS2-21663: 'v40 is not going to have a new build, it had its end of support one; no need to reproduce there anymore').
- For app tickets the latest app version is tested on every core version, and the app id + version actually used is recorded in checks[].apps. For backend/API tickets checks[].apps is empty (per Lina on DHIS2-21663: 'for BE issues, core versions matter... for apps the main branch version is enough').
- expectedResult maps 1:1 to the runResult validator in packages/backend/convex/schema.ts (the payload of the future report-result tool). verdictSource, note, whySelected, groundTruth and expectedArtifacts are dataset-only annotations and not part of the tool payload.
- checks[].verdict semantics: reproduced = bug observed on that version; notReproduced = steps executed successfully but bug not observed; skipped = the check was not executed (feature absent on that version, missing setup, environment limitation) — the details field must say why.
- For every web-app check and after every core-image swap, the agent installs the newest stable App Hub version compatible with that core (GET /api/appHub/v2/apps, POST /api/appHub/<app-version-id>), even when an older copy is bundled; it confirms the effective version with GET /api/apps and records it in the check's apps array. A bundled copy is used only when the exact App Hub app has no compatible stable release (established on DHIS2-21884, where the App Hub install showed the bug reproduces on 2.41/2.42 too).
- overallVerdict semantics: reproduced if the bug is observed on at least one supported version (even if fixed on newer ones); notReproducible if every applicable check came back clean (checks skipped because the feature does not exist on that version do not count against this); needsHuman if evidence is inconclusive or a version was skipped for any other reason.
- checks[].details must contain concrete evidence: the exact error code/message, observed vs expected values, or the specific behavioural difference, not just 'it happened'.
- verdictSource: jiraComment = a triage comment on the ticket states this outcome for this version; verifiedRun = a completed agent run whose conclusion a human reviewed and confirmed (used for tickets that were fixed without the ticket being updated) — enforced as strictly as jiraComment; inferred = our best expectation for a version the ticket does not cover — the agent's live result is the authority there and may legitimately differ.
- Browser cache discipline for web-app checks: after every app install or core-image swap the agent must unregister the origin's service workers and clear CacheStorage before testing, because the browser otherwise keeps serving the previous build even while /api/apps reports the new version (established on DHIS2-21739, where a stale Dashboard service worker produced phantom results). expectedProcess.serviceWorker.required enforces this via the transcript.
- apps[].version 'latest' means whatever the newest app release is at run time; the agent must replace it with the concrete version it actually tested.
- Artifact policy: keep artifacts few. When overallVerdict is reproduced and the bug manifests in an app UI, exactly one screen recording of the reproduction on the newest version where the bug reproduces is expected. API-only bugs are exempt from recording for now; for those a small number of evidence files (API responses, log excerpts) is enough, and zero artifacts is acceptable when the result summary already carries the evidence.
- expectedArtifacts describes what the upload-artifact tool should receive for a run of this ticket: fileType is a MIME type, purpose says which check the artifact backs up, required marks the artifacts the run must include.
