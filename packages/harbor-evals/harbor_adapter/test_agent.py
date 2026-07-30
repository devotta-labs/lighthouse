from __future__ import annotations

import json
import tempfile
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from harbor.models.agent.context import AgentContext

from harbor_adapter.agent import TriageWorkflowAgent, _publish_artifacts


class RecordingEnvironment:
    def __init__(self) -> None:
        self.ensured_dirs: list[str] = []
        self.uploads: list[tuple[str, bytes]] = []

    async def ensure_dirs(self, dirs: list[str]) -> None:
        self.ensured_dirs.extend(dirs)

    async def upload_file(self, source_path: Path, target_path: str) -> None:
        self.uploads.append((target_path, source_path.read_bytes()))


class ArtifactPublishingTest(unittest.IsolatedAsyncioTestCase):
    async def test_publishes_run_artifacts_to_harbor_convention_dir(self) -> None:
        environment = RecordingEnvironment()
        run_record = {
            "artifacts": [
                {
                    "fileName": "reproduction.webm",
                    "url": "http://127.0.0.1:3210/api/storage/example",
                }
            ]
        }

        with patch(
            "harbor_adapter.agent.urlopen",
            return_value=BytesIO(b"webm-data"),
        ) as open_url:
            await _publish_artifacts(run_record, environment)  # type: ignore[arg-type]

        self.assertEqual(environment.ensured_dirs, ["/logs/artifacts"])
        self.assertEqual(
            environment.uploads,
            [("/logs/artifacts/reproduction.webm", b"webm-data")],
        )
        open_url.assert_called_once()

    async def test_does_nothing_when_run_has_no_artifacts(self) -> None:
        environment = RecordingEnvironment()

        await _publish_artifacts({"artifacts": []}, environment)  # type: ignore[arg-type]

        self.assertEqual(environment.ensured_dirs, [])
        self.assertEqual(environment.uploads, [])

    async def test_skips_artifact_without_download_url(self) -> None:
        environment = RecordingEnvironment()
        warnings: list[str] = []

        with patch(
            "harbor_adapter.agent.urlopen",
            return_value=BytesIO(b"webm-data"),
        ):
            await _publish_artifacts(  # type: ignore[arg-type]
                {
                    "artifacts": [
                        {"fileName": "missing.webm", "url": None},
                        {
                            "fileName": "available.webm",
                            "url": "http://127.0.0.1:3210/api/storage/example",
                        },
                    ]
                },
                environment,
                warnings.append,
            )

        self.assertEqual(
            warnings,
            ["Skipping artifact 'missing.webm' because it has no download URL"],
        )
        self.assertEqual(
            environment.uploads,
            [("/logs/artifacts/available.webm", b"webm-data")],
        )

    async def test_rejects_unsafe_artifact_file_name(self) -> None:
        environment = RecordingEnvironment()

        with self.assertRaisesRegex(RuntimeError, "unsafe or missing fileName"):
            await _publish_artifacts(  # type: ignore[arg-type]
                {
                    "artifacts": [
                        {
                            "fileName": "../recording.webm",
                            "url": "http://127.0.0.1:3210/api/storage/example",
                        }
                    ]
                },
                environment,
            )

    async def test_rejects_duplicate_artifact_file_names(self) -> None:
        environment = RecordingEnvironment()
        artifact = {
            "fileName": "reproduction.webm",
            "url": "http://127.0.0.1:3210/api/storage/example",
        }

        with (
            patch(
                "harbor_adapter.agent.urlopen",
                return_value=BytesIO(b"webm-data"),
            ),
            self.assertRaisesRegex(RuntimeError, "duplicate artifact"),
        ):
            await _publish_artifacts(  # type: ignore[arg-type]
                {"artifacts": [artifact, artifact]},
                environment,
            )

    async def test_failed_replay_completes_for_zero_reward_verification(self) -> None:
        with tempfile.TemporaryDirectory() as temp_dir:
            directory = Path(temp_dir)
            replay_path = directory / "failed-run.json"
            replay_path.write_text(
                json.dumps(
                    {
                        "jiraKey": "DHIS2-21870",
                        "runStatus": "failed",
                        "result": None,
                        "artifacts": [],
                        "executionHarness": {"provider": "claude-code"},
                        "transcript": [],
                    }
                )
            )
            agent = TriageWorkflowAgent(
                logs_dir=directory / "logs",
                replay_run_path=str(replay_path),
            )

            await agent.run(
                "harbor-eval jira-key: DHIS2-21870",
                RecordingEnvironment(),  # type: ignore[arg-type]
                AgentContext(),
            )

            self.assertTrue((directory / "logs" / "trajectory.json").is_file())


if __name__ == "__main__":
    unittest.main()
