from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import tempfile
from pathlib import Path
from typing import Any, Callable, override
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

from harbor.agents.base import BaseAgent
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext

from harbor_adapter.atif import write_atif_trajectory

_JIRA_MARKER = re.compile(r"harbor-eval jira-key:\s*(DHIS2-\d+)", re.IGNORECASE)
_HARBOR_ARTIFACTS_DIR = "/logs/artifacts"
_ARTIFACT_DOWNLOAD_TIMEOUT_SECONDS = 60


def _artifact_location(
    artifact: object,
    index: int,
    warn: Callable[[str], None] | None = None,
) -> tuple[str, str] | None:
    if not isinstance(artifact, dict):
        raise RuntimeError(f"Artifact {index + 1} is not an object")

    file_name = artifact.get("fileName")
    if (
        not isinstance(file_name, str)
        or not file_name
        or file_name in {".", ".."}
        or "/" in file_name
        or "\\" in file_name
        or "\0" in file_name
    ):
        raise RuntimeError(
            f"Artifact {index + 1} has an unsafe or missing fileName"
        )

    url = artifact.get("url")
    if url is None or url == "":
        if warn is not None:
            warn(f"Skipping artifact {file_name!r} because it has no download URL")
        return None
    if not isinstance(url, str):
        raise RuntimeError(f"Artifact {file_name!r} has an invalid download URL")
    parsed_url = urlsplit(url)
    if parsed_url.scheme not in {"http", "https"} or not parsed_url.netloc:
        raise RuntimeError(f"Artifact {file_name!r} has an invalid download URL")

    return file_name, url


def _download_artifact(url: str, destination: Path) -> None:
    request = Request(url, headers={"User-Agent": "dhis2-harbor-evals"})
    with (
        urlopen(request, timeout=_ARTIFACT_DOWNLOAD_TIMEOUT_SECONDS) as response,
        destination.open("wb") as target,
    ):
        shutil.copyfileobj(response, target)


async def _publish_artifacts(
    run_record: dict[str, Any],
    environment: BaseEnvironment,
    warn: Callable[[str], None] | None = None,
) -> None:
    artifacts = run_record.get("artifacts") or []
    if not isinstance(artifacts, list):
        raise RuntimeError("Run record artifacts must be an array")
    if not artifacts:
        return

    await environment.ensure_dirs([_HARBOR_ARTIFACTS_DIR])
    published_names: set[str] = set()
    with tempfile.TemporaryDirectory(prefix="harbor-artifacts-") as temp_dir:
        staging_dir = Path(temp_dir)
        for index, artifact in enumerate(artifacts):
            location = _artifact_location(artifact, index, warn)
            if location is None:
                continue
            file_name, url = location
            if file_name in published_names:
                raise RuntimeError(
                    f"Run record contains duplicate artifact {file_name!r}"
                )
            published_names.add(file_name)

            staged_path = staging_dir / file_name
            try:
                await asyncio.to_thread(_download_artifact, url, staged_path)
            except Exception as error:
                raise RuntimeError(
                    f"Failed to download artifact {file_name!r}"
                ) from error
            if not staged_path.is_file() or staged_path.stat().st_size == 0:
                raise RuntimeError(f"Downloaded artifact {file_name!r} is empty")

            await environment.upload_file(
                staged_path,
                f"{_HARBOR_ARTIFACTS_DIR}/{file_name}",
            )


class TriageWorkflowAgent(BaseAgent):
    """Run the repository's production triage workflow as a Harbor agent."""

    SUPPORTS_ATIF = True

    def __init__(
        self,
        *args: Any,
        replay_run_path: str | None = None,
        **kwargs: Any,
    ) -> None:
        super().__init__(*args, **kwargs)
        self._replay_run_path = (
            Path(replay_run_path).expanduser().resolve()
            if replay_run_path
            else None
        )

    @staticmethod
    @override
    def name() -> str:
        return "dhis2-triage-workflow"

    @override
    def version(self) -> str | None:
        return "2"

    @override
    async def setup(self, environment: BaseEnvironment) -> None:
        # Harbor starts the Vercel Sandbox before invoking the production
        # workflow. The workflow attaches to that exact environment.
        return None

    @override
    async def run(
        self,
        instruction: str,
        environment: BaseEnvironment,
        context: AgentContext,
    ) -> None:
        match = _JIRA_MARKER.search(instruction)
        if match is None:
            raise ValueError(
                "Task instruction is missing the 'harbor-eval jira-key:' marker"
            )
        jira_key = match.group(1).upper()

        package_dir = Path(__file__).resolve().parents[1]
        self.logs_dir.mkdir(parents=True, exist_ok=True)
        run_path = (self.logs_dir / "run.json").resolve()
        sandbox_name = getattr(environment, "sandbox_name", None)

        env = os.environ.copy()
        env.update(self.extra_env)
        provider = env.get("TRIAGE_HARNESS_PROVIDER", "claude-code").strip()
        if not provider:
            provider = "claude-code"
        if self._replay_run_path is not None:
            if not self._replay_run_path.is_file():
                raise FileNotFoundError(
                    f"Replay run record does not exist: {self._replay_run_path}"
                )
            shutil.copy2(self._replay_run_path, run_path)
            (self.logs_dir / "executor-stdout.txt").write_text(
                f"Replayed {self._replay_run_path}\n",
                encoding="utf-8",
            )
            (self.logs_dir / "executor-stderr.txt").write_text(
                "", encoding="utf-8"
            )
        else:
            command = [
                "pnpm",
                "exec",
                "tsx",
                "src/execute-case.ts",
                jira_key,
                provider,
                "--output",
                str(run_path),
            ]
            if sandbox_name:
                command.extend(["--sandbox-name", sandbox_name])
            process = await asyncio.create_subprocess_exec(
                *command,
                cwd=package_dir,
                env=env,
                stdout=asyncio.subprocess.PIPE,
                stderr=asyncio.subprocess.PIPE,
            )
            stdout, stderr = await process.communicate()

            (self.logs_dir / "executor-stdout.txt").write_bytes(stdout)
            (self.logs_dir / "executor-stderr.txt").write_bytes(stderr)

            if process.returncode != 0:
                raise RuntimeError(
                    f"Workflow executor for {jira_key} exited "
                    f"{process.returncode}; see Harbor agent logs"
                )

        if not run_path.is_file():
            raise RuntimeError(
                f"Workflow executor for {jira_key} produced no run record"
            )
        run_record = json.loads(run_path.read_text())
        if run_record.get("jiraKey") != jira_key:
            raise RuntimeError(
                f"Run record key {run_record.get('jiraKey')!r} "
                f"does not match {jira_key}"
            )
        if run_record.get("runStatus") != "succeeded" or not run_record.get("result"):
            self.logger.warning(
                "Workflow executor for %s did not complete successfully "
                "(status=%r, result=%s); continuing so Harbor can record "
                "a zero reward",
                jira_key,
                run_record.get("runStatus"),
                "present" if run_record.get("result") else "missing",
            )

        await _publish_artifacts(run_record, environment, self.logger.warning)

        trajectory = write_atif_trajectory(
            run_record,
            self.logs_dir / "trajectory.json",
            agent_name=self.name(),
            agent_version=self.version() or "unknown",
            harbor_session_id=self.session_id,
        )
        if trajectory.final_metrics:
            context.n_input_tokens = trajectory.final_metrics.total_prompt_tokens
            context.n_output_tokens = trajectory.final_metrics.total_completion_tokens

        harness_identity = run_record.get("executionHarness") or {}
        context.metadata = {
            "jira_key": jira_key,
            "execution_harness_provider": harness_identity.get("provider", provider),
            "execution_harness_model": harness_identity.get("model"),
            "execution_harness_reasoning_effort": harness_identity.get(
                "reasoningEffort"
            ),
            "workflow_run_id": run_record.get("workflowRunId"),
            "run_status": run_record.get("runStatus"),
            "source_runner": "packages/harbor-evals/src/execute-case.ts",
            "vercel_sandbox_name": sandbox_name,
            "replayed_from": (
                str(self._replay_run_path)
                if self._replay_run_path is not None
                else None
            ),
        }
