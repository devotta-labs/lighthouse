from __future__ import annotations

import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

from harbor_adapter.agent import _publish_artifacts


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


if __name__ == "__main__":
    unittest.main()
