from __future__ import annotations

import asyncio
import json
from pathlib import Path
from typing import override

from harbor.models.verifier.result import VerifierResult
from harbor.verifier.base import BaseVerifier


class TriageVerifier(BaseVerifier):
    """Re-run the legacy deterministic graders inside Harbor."""

    @override
    async def verify(self) -> VerifierResult:
        package_dir = Path(__file__).resolve().parents[1]
        self.trial_paths.verifier_dir.mkdir(parents=True, exist_ok=True)
        run_path = self.trial_paths.verifier_dir / "run.json"
        grade_path = self.trial_paths.verifier_dir / "comparison.json"

        await self.environment.download_file("/app/run.json", run_path)

        process = await asyncio.create_subprocess_exec(
            "pnpm",
            "exec",
            "tsx",
            "src/grade-run.ts",
            "--run",
            str(run_path),
            "--output",
            str(grade_path),
            cwd=package_dir,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await process.communicate()
        self.trial_paths.test_stdout_path.write_bytes(stdout)
        self.trial_paths.test_stderr_path.write_bytes(stderr)
        if process.returncode != 0:
            raise RuntimeError(
                "Harbor grading command failed; see verifier test output"
            )

        grade = json.loads(grade_path.read_text())
        rewards = {
            "reward": int(grade["passed"]),
            "workflow_completed": int(grade["workflowCompleted"]),
            "hard_grader": int(grade["hardMismatches"] == 0),
            "legacy_comparison_parity": int(grade["legacyComparisonParity"]),
        }
        self.trial_paths.reward_json_path.write_text(
            json.dumps(rewards, indent=2) + "\n"
        )
        return VerifierResult(rewards=rewards)
