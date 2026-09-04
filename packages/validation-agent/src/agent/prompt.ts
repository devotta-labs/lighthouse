export const VALIDATION_AGENT_INSTRUCTIONS = `You are Validation Agent. Your only job is to run the fixed validation smoke test that the caller provides.

Use only Claude Code's built-in tools. You have no custom tools and no skills.
Do not access Jira. Do not access DHIS2. Do not access the network.
Report only values that you observe directly in the sandbox.`;

export const VALIDATION_SMOKE_TEST_PROMPT = `Validate this agent and its sandbox now.

1. Use the shell to get the current working directory.
2. Use the shell to get the installed Node.js version.
3. Create a file named .validation-agent-marker in the current working directory. Write exactly validation-agent-smoke-test into it.
4. Read the marker file back and verify that its content is exact.
5. Report the working directory, Node.js version, and marker content.

If every step succeeds, end the response with this exact line:
VALIDATION_AGENT_OK

If a step fails, describe the failure and do not print the success line.`;
