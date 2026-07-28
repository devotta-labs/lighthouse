from __future__ import annotations

import asyncio
import json
import os
import re
import shutil
import time
from pathlib import Path
from typing import override

from harbor.agents.base import BaseAgent
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext

_JIRA_MARKER = re.compile(r"harbor-eval jira-key:\s*(DHIS2-\d+)", re.IGNORECASE)


class TriageWorkflowAgent(BaseAgent):
    """Run the repository's production triage workflow as a Harbor agent."""

    SUPPORTS_ATIF = False

    @staticmethod
    @override
    def name() -> str:
        return "dhis2-triage-workflow"

    @override
    def version(self) -> str | None:
        return "1"

    @override
    async def setup(self, environment: BaseEnvironment) -> None:
        # The evaluated agent is provisioned by the production Vercel Sandbox
        # workflow. Harbor's task container only carries the result to grading.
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
        repo_dir = package_dir.parents[1]
        legacy_package_dir = repo_dir / "packages" / "triage-agent"
        runs_dir = legacy_package_dir / "evals" / "runs"
        started_ns = time.time_ns()

        env = os.environ.copy()
        env.update(self.extra_env)
        provider = env.get("TRIAGE_HARNESS_PROVIDER", "claude-code").strip()
        if not provider:
            provider = "claude-code"
        process = await asyncio.create_subprocess_exec(
            "pnpm",
            "exec",
            "tsx",
            "evals/run-case.ts",
            jira_key,
            provider,
            cwd=legacy_package_dir,
            env=env,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        stdout, stderr = await process.communicate()

        self.logs_dir.mkdir(parents=True, exist_ok=True)
        (self.logs_dir / "legacy-stdout.txt").write_bytes(stdout)
        (self.logs_dir / "legacy-stderr.txt").write_bytes(stderr)

        if process.returncode != 0:
            raise RuntimeError(
                f"Legacy workflow runner for {jira_key} exited "
                f"{process.returncode}; see Harbor agent logs"
            )

        candidates = [
            path
            for path in runs_dir.glob(f"{jira_key}-*.json")
            if path.stat().st_mtime_ns >= started_ns
        ]
        if not candidates:
            raise RuntimeError(
                f"Legacy workflow runner for {jira_key} produced no run record"
            )
        run_path = max(candidates, key=lambda path: path.stat().st_mtime_ns)
        run_record = json.loads(run_path.read_text())
        if run_record.get("jiraKey") != jira_key:
            raise RuntimeError(
                f"Legacy run record key {run_record.get('jiraKey')!r} "
                f"does not match {jira_key}"
            )

        harbor_run_path = self.logs_dir / "run.json"
        shutil.copy2(run_path, harbor_run_path)
        await environment.upload_file(harbor_run_path, "/app/run.json")

        context.metadata = {
            "jira_key": jira_key,
            "execution_harness_provider": provider,
            "execution_harness_model": env.get("TRIAGE_HARNESS_MODEL"),
            "legacy_workflow_run_id": run_record.get("workflowRunId"),
            "legacy_run_status": run_record.get("runStatus"),
            "source_runner": "packages/triage-agent/evals/run-case.ts",
        }
