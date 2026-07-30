from __future__ import annotations

import asyncio
import hashlib
import ipaddress
import json
import os
import shlex
import tarfile
import tempfile
import uuid
from pathlib import Path
from typing import Any, override

from harbor.environments.base import BaseEnvironment, ExecResult
from harbor.environments.capabilities import (
    EnvironmentCapabilities,
    EnvironmentResourceCapabilities,
)
from harbor.models.task.config import NetworkMode, NetworkPolicy

# Tasks allow a five-hour agent phase; keep one additional hour for bootstrap.
_DEFAULT_SANDBOX_TIMEOUT_MS = 6 * 60 * 60 * 1_000


class VercelSandboxEnvironment(BaseEnvironment):
    """Harbor environment backed by the production Vercel Sandbox runtime."""

    def __init__(
        self,
        *args: Any,
        vcpus: int | None = None,
        timeout_ms: int = _DEFAULT_SANDBOX_TIMEOUT_MS,
        ports: list[int] | None = None,
        bridge_timeout_sec: int = 1_800,
        **kwargs: Any,
    ) -> None:
        self._vcpus = vcpus
        self._timeout_ms = timeout_ms
        self._ports = ports or [4000, 8080]
        self._bridge_timeout_sec = bridge_timeout_sec
        self._started = False
        super().__init__(*args, **kwargs)
        self.sandbox_name = self._sandbox_name(self.session_id)

    @staticmethod
    def _sandbox_name(session_id: str) -> str:
        safe = "".join(
            character if character.isalnum() or character == "-" else "-"
            for character in session_id.lower()
        ).strip("-")
        safe = safe or "harbor-trial"
        if len(safe) <= 63:
            return safe
        digest = hashlib.sha256(safe.encode()).hexdigest()[:10]
        return f"{safe[:52].rstrip('-')}-{digest}"

    @staticmethod
    @override
    def type() -> str:
        return "vercel-sandbox"

    @classmethod
    @override
    def preflight(cls) -> None:
        has_oidc = bool(os.environ.get("VERCEL_OIDC_TOKEN"))
        has_access_token = all(
            os.environ.get(name)
            for name in ("VERCEL_TOKEN", "VERCEL_TEAM_ID", "VERCEL_PROJECT_ID")
        )
        if not has_oidc and not has_access_token:
            raise SystemExit(
                "Vercel Sandbox requires VERCEL_OIDC_TOKEN or "
                "VERCEL_TOKEN + VERCEL_TEAM_ID + VERCEL_PROJECT_ID."
            )

    @classmethod
    @override
    def resource_capabilities(cls) -> EnvironmentResourceCapabilities:
        return EnvironmentResourceCapabilities(cpu_request=True)

    @property
    @override
    def capabilities(self) -> EnvironmentCapabilities:
        return EnvironmentCapabilities(
            disable_internet=True,
            network_allowlist=True,
            network_allowlist_hostnames=True,
            network_allowlist_wildcard_hostnames=True,
            network_allowlist_ipv4_addresses=True,
            network_allowlist_ipv6_addresses=True,
            network_allowlist_ipv4_cidrs=True,
            network_allowlist_ipv6_cidrs=True,
            dynamic_network_policy=True,
        )

    @override
    def _validate_definition(self) -> None:
        unsupported = [
            self.environment_dir / name
            for name in ("Dockerfile", "docker-compose.yaml")
            if (self.environment_dir / name).exists()
        ]
        if unsupported or self.task_env_config.docker_image:
            raise ValueError(
                "VercelSandboxEnvironment uses the production node24 runtime "
                "and does not accept Dockerfiles, Compose files, or docker_image."
            )

    def _to_vercel_network_policy(self, policy: NetworkPolicy) -> Any:
        if policy.network_mode == NetworkMode.PUBLIC:
            return "allow-all"
        if policy.network_mode == NetworkMode.NO_NETWORK:
            return "deny-all"

        domains: list[str] = []
        subnets: list[str] = []
        for host in policy.allowed_hosts:
            try:
                network = ipaddress.ip_network(host, strict=False)
            except ValueError:
                try:
                    address = ipaddress.ip_address(host)
                except ValueError:
                    domains.append(host)
                else:
                    suffix = 32 if address.version == 4 else 128
                    subnets.append(f"{address}/{suffix}")
            else:
                subnets.append(str(network))

        result: dict[str, Any] = {}
        if domains:
            result["allow"] = domains
        if subnets:
            result["subnets"] = {"allow": subnets}
        return result

    async def _bridge(self, operation: str, **payload: Any) -> dict[str, Any]:
        package_dir = Path(__file__).resolve().parents[1]
        process = await asyncio.create_subprocess_exec(
            "pnpm",
            "exec",
            "tsx",
            "src/vercel-environment-bridge.ts",
            cwd=package_dir,
            env=os.environ.copy(),
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
        )
        request = json.dumps(
            {
                "operation": operation,
                "sandboxName": self.sandbox_name,
                **payload,
            }
        ).encode()
        try:
            stdout, stderr = await asyncio.wait_for(
                process.communicate(request), timeout=self._bridge_timeout_sec
            )
        except TimeoutError:
            process.kill()
            await process.wait()
            raise RuntimeError(
                f"Vercel Sandbox bridge timed out during {operation}"
            ) from None

        lines = [line for line in stdout.decode().splitlines() if line.strip()]
        if not lines:
            raise RuntimeError(
                f"Vercel Sandbox bridge returned no response during {operation}: "
                f"{stderr.decode().strip()}"
            )
        response = json.loads(lines[-1])
        if process.returncode != 0 or not response.get("ok"):
            detail = response.get("error") or stderr.decode().strip()
            raise RuntimeError(
                f"Vercel Sandbox bridge failed during {operation}: {detail}"
            )
        return response

    @override
    async def start(self, force_build: bool) -> None:
        if force_build:
            raise ValueError("Vercel Sandbox does not support force_build")
        provider = (
            os.environ.get("TRIAGE_HARNESS_PROVIDER", "claude-code").strip()
            or "claude-code"
        )
        try:
            await self._bridge(
                "start",
                harnessProvider=provider,
                vcpus=self._vcpus or self._effective_cpus or 8,
                timeoutMs=self._timeout_ms,
                ports=self._ports,
                env=self._startup_env(),
                networkPolicy=self._to_vercel_network_policy(self.network_policy),
            )
        except Exception:
            try:
                await self._bridge("delete")
            except Exception as cleanup_error:
                self.logger.warning(
                    "Failed to clean up Vercel Sandbox after startup error: %s",
                    cleanup_error,
                )
            raise
        self._started = True
        await self.ensure_dirs(self._mount_targets(writable_only=True))
        await self._upload_environment_dir_after_start()

    @override
    async def stop(self, delete: bool) -> None:
        if not self._started:
            return
        try:
            await self._bridge("delete" if delete else "stop")
        finally:
            self._started = False

    @override
    async def _apply_network_policy(self, network_policy: NetworkPolicy) -> None:
        await self._bridge(
            "network-policy",
            networkPolicy=self._to_vercel_network_policy(network_policy),
        )

    @override
    async def exec(
        self,
        command: str,
        cwd: str | None = None,
        env: dict[str, str] | None = None,
        timeout_sec: int | None = None,
        user: str | int | None = None,
    ) -> ExecResult:
        response = await self._bridge(
            "exec",
            command=command,
            cwd=cwd or self.task_env_config.workdir,
            env=self._merge_env(env),
            timeoutMs=timeout_sec * 1_000 if timeout_sec is not None else None,
            user=self._resolve_user(user),
        )
        stdout = response.get("stdout")
        stderr = response.get("stderr")
        callback = self._output_callback()
        if callback:
            if stdout:
                await callback(stdout, "stdout")
            if stderr:
                await callback(stderr, "stderr")
        return ExecResult(
            stdout=stdout,
            stderr=stderr,
            return_code=int(response["exitCode"]),
        )

    @override
    async def upload_file(self, source_path: Path | str, target_path: str) -> None:
        await self._bridge(
            "upload",
            sourcePath=str(Path(source_path).resolve()),
            targetPath=target_path,
        )

    @override
    async def download_file(
        self, source_path: str, target_path: Path | str
    ) -> None:
        await self._bridge(
            "download",
            sourcePath=source_path,
            targetPath=str(Path(target_path).resolve()),
        )

    @override
    async def upload_dir(self, source_dir: Path | str, target_dir: str) -> None:
        source = Path(source_dir).resolve()
        remote_archive = f"/tmp/.harbor-upload-{uuid.uuid4().hex}.tar.gz"
        with tempfile.TemporaryDirectory() as temp_dir:
            archive = Path(temp_dir) / "upload.tar.gz"
            with tarfile.open(archive, "w:gz") as tar:
                tar.add(source, arcname=".")
            await self.upload_file(archive, remote_archive)
            try:
                result = await self.exec(
                    f"mkdir -p {shlex.quote(target_dir)} && "
                    f"tar -xzf {shlex.quote(remote_archive)} "
                    f"-C {shlex.quote(target_dir)}",
                    timeout_sec=300,
                    user="root",
                )
                if result.return_code != 0:
                    raise RuntimeError(result.stderr or result.stdout)
            finally:
                await self.exec(
                    f"rm -f {shlex.quote(remote_archive)}",
                    timeout_sec=30,
                    user="root",
                )

    @override
    async def download_dir(
        self, source_dir: str, target_dir: Path | str
    ) -> None:
        target = Path(target_dir).resolve()
        remote_archive = f"/tmp/.harbor-download-{uuid.uuid4().hex}.tar.gz"
        with tempfile.TemporaryDirectory() as temp_dir:
            archive = Path(temp_dir) / "download.tar.gz"
            try:
                result = await self.exec(
                    f"tar -czf {shlex.quote(remote_archive)} "
                    f"-C {shlex.quote(source_dir)} .",
                    timeout_sec=300,
                    user="root",
                )
                if result.return_code != 0:
                    raise RuntimeError(result.stderr or result.stdout)
                await self.download_file(remote_archive, archive)
                target.mkdir(parents=True, exist_ok=True)
                with tarfile.open(archive, "r:gz") as tar:
                    tar.extractall(target, filter="data")
            finally:
                await self.exec(
                    f"rm -f {shlex.quote(remote_archive)}",
                    timeout_sec=30,
                    user="root",
                )
