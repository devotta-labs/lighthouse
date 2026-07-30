from __future__ import annotations

import unittest

from harbor_adapter.atif import create_atif_trajectory


class AtifConversionTest(unittest.TestCase):
    def test_converts_ui_message_tools_usage_and_failures(self) -> None:
        trajectory = create_atif_trajectory(
            {
                "jiraKey": "DHIS2-21870",
                "workflowRunId": "workflow-1",
                "runStatus": "succeeded",
                "prompt": "Test the ticket.",
                "executionHarness": {
                    "provider": "claude-code",
                    "model": "claude-opus-5",
                    "reasoningEffort": "medium",
                },
                "workflowResult": {
                    "startedAt": "2026-07-28T10:00:00Z",
                    "completedAt": "2026-07-28T10:01:00Z",
                    "result": {
                        "sessionId": "session-1",
                        "finishReason": "stop",
                        "usage": {"inputTokens": 100, "outputTokens": 25},
                    },
                },
                "transcript": [
                    {
                        "role": "assistant",
                        "parts": [
                            {"type": "step-start"},
                            {
                                "type": "reasoning",
                                "text": "Inspect the environment.",
                            },
                            {
                                "type": "tool-bash",
                                "toolCallId": "call-1",
                                "state": "output-available",
                                "input": {"command": "pwd"},
                                "output": {
                                    "exitCode": 0,
                                    "stdout": "/vercel/sandbox",
                                },
                            },
                            {"type": "step-start"},
                            {
                                "type": "tool-read",
                                "toolCallId": "call-2",
                                "state": "output-error",
                                "input": {"file_path": "missing"},
                                "errorText": "File not found",
                            },
                        ],
                    }
                ],
            },
            agent_name="dhis2-triage-workflow",
            agent_version="2",
            harbor_session_id="harbor-1",
        )

        self.assertEqual(len(trajectory.steps), 3)
        self.assertEqual(trajectory.steps[1].tool_calls[0].function_name, "bash")
        self.assertEqual(
            trajectory.steps[2].observation.results[0].content,
            "File not found",
        )
        self.assertEqual(trajectory.final_metrics.total_prompt_tokens, 100)
        self.assertEqual(trajectory.final_metrics.total_completion_tokens, 25)
        self.assertEqual(trajectory.final_metrics.extra["duration_ms"], 60_000)


if __name__ == "__main__":
    unittest.main()
