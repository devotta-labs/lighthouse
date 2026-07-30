from __future__ import annotations

import os
import re
import tomllib
import unittest
from inspect import signature
from pathlib import Path
from unittest.mock import AsyncMock, Mock, patch

from harbor.models.task.config import NetworkMode, NetworkPolicy

from harbor_adapter.environment import VercelSandboxEnvironment


class VercelSandboxEnvironmentTest(unittest.TestCase):
    def test_sandbox_timeout_exceeds_every_agent_timeout(self) -> None:
        package_dir = Path(__file__).resolve().parents[1]
        default_timeout_ms = signature(
            VercelSandboxEnvironment.__init__
        ).parameters["timeout_ms"].default
        harbor_config = (package_dir / "harbor.yaml").read_text()
        match = re.search(r"^\s+timeout_ms:\s*(\d+)\s*$", harbor_config, re.MULTILINE)

        if match is None:
            self.fail("harbor.yaml is missing environment.kwargs.timeout_ms")
        self.assertEqual(int(match.group(1)), default_timeout_ms)
        for task_path in sorted((package_dir / "triage").glob("*/task.toml")):
            task = tomllib.loads(task_path.read_text())
            agent_timeout_ms = task["agent"]["timeout_sec"] * 1_000
            self.assertGreater(
                default_timeout_ms,
                agent_timeout_ms,
                f"{task_path.parent.name}: sandbox must outlive the agent",
            )

    def test_sandbox_names_are_safe_and_stable(self) -> None:
        raw = "dhis2/triage__" + ("Very_Long_Name." * 10)
        first = VercelSandboxEnvironment._sandbox_name(raw)
        second = VercelSandboxEnvironment._sandbox_name(raw)

        self.assertEqual(first, second)
        self.assertLessEqual(len(first), 63)
        self.assertRegex(first, r"^[a-z0-9][a-z0-9-]*[a-z0-9]$")

    def test_network_policies_map_to_vercel(self) -> None:
        environment = object.__new__(VercelSandboxEnvironment)

        self.assertEqual(
            environment._to_vercel_network_policy(
                NetworkPolicy(network_mode=NetworkMode.PUBLIC)
            ),
            "allow-all",
        )
        self.assertEqual(
            environment._to_vercel_network_policy(
                NetworkPolicy(network_mode=NetworkMode.NO_NETWORK)
            ),
            "deny-all",
        )
        self.assertEqual(
            environment._to_vercel_network_policy(
                NetworkPolicy(
                    network_mode=NetworkMode.ALLOWLIST,
                    allowed_hosts=["github.com", "10.0.0.1", "2001:db8::/32"],
                )
            ),
            {
                "allow": ["github.com"],
                "subnets": {"allow": ["10.0.0.1/32", "2001:db8::/32"]},
            },
        )


class VercelSandboxEnvironmentStartTest(unittest.IsolatedAsyncioTestCase):
    def environment(self) -> VercelSandboxEnvironment:
        environment = object.__new__(VercelSandboxEnvironment)
        environment._vcpus = 8
        environment._timeout_ms = 1_000
        environment._ports = [4000, 8080]
        environment._started = False
        environment._startup_env = Mock(return_value={})
        environment._to_vercel_network_policy = Mock(return_value="allow-all")
        environment._network_policy = Mock()
        environment.ensure_dirs = AsyncMock()
        environment._mount_targets = Mock(return_value=[])
        environment._upload_environment_dir_after_start = AsyncMock()
        environment.logger = Mock()
        return environment

    async def test_empty_harness_provider_uses_default(self) -> None:
        environment = self.environment()
        environment._bridge = AsyncMock(return_value={})

        with patch.dict(os.environ, {"TRIAGE_HARNESS_PROVIDER": ""}):
            await environment.start(force_build=False)

        environment._bridge.assert_awaited_once_with(
            "start",
            harnessProvider="claude-code",
            vcpus=8,
            timeoutMs=1_000,
            ports=[4000, 8080],
            env={},
            networkPolicy="allow-all",
        )

    async def test_startup_failure_attempts_delete(self) -> None:
        environment = self.environment()
        environment._bridge = AsyncMock(
            side_effect=[RuntimeError("start failed"), {}]
        )

        with self.assertRaisesRegex(RuntimeError, "start failed"):
            await environment.start(force_build=False)

        self.assertEqual(
            [call.args for call in environment._bridge.await_args_list],
            [("start",), ("delete",)],
        )
        self.assertFalse(environment._started)


if __name__ == "__main__":
    unittest.main()
