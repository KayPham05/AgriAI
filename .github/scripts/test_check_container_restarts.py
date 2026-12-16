"""Unit tests for check-container-restarts.sh and staging Compose log labels."""

import json
import os
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


REPO_ROOT = Path(__file__).resolve().parents[2]
SCRIPT_PATH = Path(__file__).with_name("check-container-restarts.sh")
SECURITY_OVERLAY = REPO_ROOT / "docker-compose.staging-security.yml"


def resolve_bash() -> str:
    if sys.platform == "win32":
        git = shutil.which("git")
        if not git:
            raise unittest.SkipTest("git not found on PATH to locate bash.exe")
        bash = Path(git).parents[1] / "bin" / "bash.exe"
        if not bash.is_file():
            raise unittest.SkipTest(f"bash.exe not found at {bash}")
        return str(bash)
    return "bash"


def bash_has_tool(bash: str, tool: str) -> bool:
    probe = subprocess.run(
        [bash, "-c", f"command -v {tool} >/dev/null 2>&1"],
        capture_output=True,
        text=True,
        check=False,
    )
    return probe.returncode == 0


class RestartMonitorScriptTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.state_dir = self.root / "state"
        self.bin_dir = self.root / "bin"
        self.bin_dir.mkdir(parents=True, exist_ok=True)
        self.log_file = self.root / "syslog.log"
        self.ps_calls = self.root / "ps_calls.log"
        self.inspect_calls = self.root / "inspect_calls.log"
        self.containers_file = self.root / "containers.txt"
        self._install_shims()

    def _install_shims(self):
        # Write LF-only shims so bash.exe on Windows executes them without CR errors.
        docker_shim = self.bin_dir / "docker"
        docker_shim.write_bytes(
            (
                "#!/usr/bin/env bash\n"
                "set -euo pipefail\n"
                'cmd="${1:-}"; shift || true\n'
                'if [[ "$cmd" == "ps" ]]; then\n'
                '  if [[ "${MOCK_DOCKER_FAIL:-0}" == "1" ]]; then exit 1; fi\n'
                '  printf "%s\\n" "$*" >> "$MOCK_PS_CALLS"\n'
                '  while read -r _svc cid _cnt; do\n'
                '    [[ -n "${cid:-}" ]] && printf "%s\\n" "$cid"\n'
                '  done < "$MOCK_CONTAINERS"\n'
                'elif [[ "$cmd" == "inspect" ]]; then\n'
                '  printf "%s\\n" "$*" >> "$MOCK_INSPECT_CALLS"\n'
                '  cat "$MOCK_CONTAINERS"\n'
                "else\n"
                '  echo "unexpected docker subcommand: $cmd" >&2\n'
                "  exit 9\n"
                "fi\n"
            ).encode("utf-8")
        )
        logger_shim = self.bin_dir / "logger"
        logger_shim.write_bytes(
            (
                "#!/usr/bin/env bash\n"
                'printf "%s\\n" "$*" >> "$MOCK_LOGGER_OUT"\n'
            ).encode("utf-8")
        )
        docker_shim.chmod(0o755)
        logger_shim.chmod(0o755)

        if sys.platform == "win32" and not bash_has_tool(resolve_bash(), "flock"):
            # Git Bash on Windows ships timeout but not flock; stub flock only for non-lock tests.
            flock_shim = self.bin_dir / "flock"
            flock_shim.write_bytes(b"#!/usr/bin/env bash\nexit 0\n")
            flock_shim.chmod(0o755)

    def _run_script(self, rows: list[tuple[str, str, int]], *, fail_docker: bool = False):
        bash = resolve_bash()
        if not bash_has_tool(bash, "timeout"):
            raise unittest.SkipTest("timeout command not available in bash")
        lines = "".join(f"{svc} {cid} {cnt}\n" for svc, cid, cnt in rows)
        self.containers_file.write_bytes(lines.encode("utf-8"))
        env = os.environ.copy()
        env.update(
            {
                "PATH": f"{self.bin_dir}{os.pathsep}{env.get('PATH', '')}",
                "TOMARI_COMPOSE_PROJECT": "agrivision",
                "TOMARI_RESTART_STATE_DIR": str(self.state_dir),
                "MOCK_CONTAINERS": str(self.containers_file),
                "MOCK_LOGGER_OUT": str(self.log_file),
                "MOCK_PS_CALLS": str(self.ps_calls),
                "MOCK_INSPECT_CALLS": str(self.inspect_calls),
                "MOCK_DOCKER_FAIL": "1" if fail_docker else "0",
            }
        )
        proc = subprocess.run(
            [bash, str(SCRIPT_PATH)],
            env=env,
            capture_output=True,
            text=True,
            check=False,
        )
        if not fail_docker:
            self.assertEqual(proc.returncode, 0, msg=f"stderr={proc.stderr}")
        return proc

    def _logged_lines(self) -> list[str]:
        if not self.log_file.exists():
            return []
        return self.log_file.read_text(encoding="utf-8").splitlines()

    def test_first_run_records_baseline_without_logging(self):
        self._run_script([("frontend", "cid-front-1", 0), ("backend", "cid-back-1", 2)])
        self.assertEqual(self._logged_lines(), [])
        self.assertEqual((self.state_dir / "frontend").read_text().strip(), "cid-front-1 0")
        self.assertEqual((self.state_dir / "backend").read_text().strip(), "cid-back-1 2")

    def test_restart_count_increase_logs_to_syslog(self):
        self._run_script([("frontend", "cid-front-1", 0)])
        self._run_script([("frontend", "cid-front-1", 1)])
        self._run_script([("frontend", "cid-front-1", 1)])
        self._run_script([("frontend", "cid-front-1", 3)])
        self.assertEqual(
            self._logged_lines(),
            [
                "-t tomari-restart frontend restarts=1",
                "-t tomari-restart frontend restarts=3",
            ],
        )
        self.assertEqual((self.state_dir / "frontend").read_text().strip(), "cid-front-1 3")

    def test_recreated_container_with_zero_restarts_does_not_alert(self):
        self._run_script([("frontend", "cid-front-1", 2)])
        self._run_script([("frontend", "cid-front-2", 0)])
        self.assertEqual(self._logged_lines(), [])
        self.assertEqual((self.state_dir / "frontend").read_text().strip(), "cid-front-2 0")

    def test_recreated_container_that_already_crashed_alerts(self):
        self._run_script([("frontend", "cid-front-1", 0)])
        self._run_script([("frontend", "cid-front-2", 1)])
        self.assertEqual(self._logged_lines(), ["-t tomari-restart frontend restarts=1"])
        self.assertEqual((self.state_dir / "frontend").read_text().strip(), "cid-front-2 1")

    def test_missing_containers_exits_cleanly_and_preserves_state(self):
        self._run_script([("frontend", "cid-front-1", 0)])
        self.inspect_calls.unlink()
        self._run_script([])
        self.assertFalse(self.inspect_calls.exists())
        self.assertEqual((self.state_dir / "frontend").read_text().strip(), "cid-front-1 0")
        ps_args = self.ps_calls.read_text(encoding="utf-8")
        self.assertIn("--filter label=com.docker.compose.project=agrivision", ps_args)
        self.assertIn("--filter label=com.docker.compose.oneoff=False", ps_args)

    def test_docker_failure_exits_nonzero(self):
        proc = self._run_script([], fail_docker=True)
        self.assertNotEqual(proc.returncode, 0)
        self.assertEqual(self._logged_lines(), [])

    @unittest.skipUnless(sys.platform.startswith("linux"), "POSIX flock")
    def test_held_lock_exits_zero_without_calling_docker_or_logger(self):
        import fcntl

        bash = resolve_bash()
        for tool in ("flock", "timeout"):
            if not bash_has_tool(bash, tool):
                raise unittest.SkipTest(f"{tool} command not available in bash")

        self.state_dir.mkdir(parents=True, exist_ok=True)
        with (self.state_dir / ".lock").open("a", encoding="utf-8") as lock_file:
            fcntl.flock(lock_file, fcntl.LOCK_EX)
            proc = self._run_script([("frontend", "cid-front-1", 1)])
        self.assertEqual(proc.returncode, 0)
        self.assertFalse(self.ps_calls.exists())
        self.assertFalse(self.inspect_calls.exists())
        self.assertEqual(self._logged_lines(), [])


class SecurityOverlayLoggingTests(unittest.TestCase):
    def test_security_overlay_enables_compose_service_log_label(self):
        text = SECURITY_OVERLAY.read_text(encoding="utf-8")
        self.assertIn("labels: com.docker.compose.service", text)

        docker = shutil.which("docker")
        if not docker:
            return
        probe = subprocess.run([docker, "compose", "version"], capture_output=True, text=True, check=False)
        if probe.returncode != 0:
            return

        with tempfile.TemporaryDirectory() as tmp:
            override = Path(tmp) / "docker-compose.prod.yml"
            override.write_text(
                "services:\n"
                "  cloudflared:\n"
                "    image: cloudflare/cloudflared:latest\n",
                encoding="utf-8",
            )
            env = os.environ.copy()
            env.update(
                {
                    "POSTGRES_PASSWORD": "placeholder",
                    "JWT_SECRET": "placeholder",
                    "TOMARI_RUNTIME_DB_CONNECTION": "placeholder",
                }
            )
            result = subprocess.run(
                [
                    docker,
                    "compose",
                    "-f",
                    str(REPO_ROOT / "docker-compose.yml"),
                    "-f",
                    str(override),
                    "-f",
                    str(SECURITY_OVERLAY),
                    "config",
                    "--format",
                    "json",
                ],
                env=env,
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(result.returncode, 0, msg=result.stderr)
            services = json.loads(result.stdout)["services"]
            for name in ("postgres", "ai-service", "backend", "frontend", "cloudflared"):
                logging_cfg = services[name]["logging"]
                self.assertEqual(logging_cfg["driver"], "json-file", msg=name)
                self.assertEqual(logging_cfg["options"]["labels"], "com.docker.compose.service", msg=name)
