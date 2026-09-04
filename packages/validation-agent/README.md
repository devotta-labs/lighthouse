# @workspace/validation-agent

A minimal Claude Code harness agent for checking that the shared agent runtime
and a plain Vercel Sandbox work end to end.

The agent has no custom tools and no skills. It keeps Claude Code's built-in
tools so it can execute the fixed smoke test inside the sandbox. The sandbox
uses Vercel's default compute size and does not install Docker, DHIS2, a browser,
or any other domain-specific dependencies.

This package is intentionally non-durable. A caller creates a session, runs
`VALIDATION_SMOKE_TEST_PROMPT`, and destroys the session when the result is
available.
