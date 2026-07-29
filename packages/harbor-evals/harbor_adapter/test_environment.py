from __future__ import annotations

import unittest

from harbor.models.task.config import NetworkMode, NetworkPolicy

from harbor_adapter.environment import VercelSandboxEnvironment


class VercelSandboxEnvironmentTest(unittest.TestCase):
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


if __name__ == "__main__":
    unittest.main()
