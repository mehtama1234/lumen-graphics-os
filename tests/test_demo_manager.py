"""The one-command demo must not run with an unpinned pnpm executable."""

from __future__ import annotations

import os
import subprocess
from pathlib import Path

REPOSITORY_ROOT = Path(__file__).resolve().parents[1]


def _make_demo_fixture(tmp_path: Path) -> tuple[Path, Path]:
    repo = tmp_path / "repo"
    fake_bin = tmp_path / "bin"
    (repo / "scripts").mkdir(parents=True)
    (repo / "apps/web/node_modules/.bin").mkdir(parents=True)
    (repo / ".venv/bin").mkdir(parents=True)
    fake_bin.mkdir()

    (repo / "scripts/demo.sh").write_text(
        (REPOSITORY_ROOT / "scripts/demo.sh").read_text(encoding="utf-8"),
        encoding="utf-8",
    )
    (repo / "package.json").write_text(
        '{"packageManager":"pnpm@12.21.0"}\n', encoding="utf-8"
    )
    fake_corepack = fake_bin / "corepack"
    fake_corepack.write_text(
        """#!/usr/bin/env bash
set -euo pipefail
printf 'corepack %s\\n' "$*" >> "$DEMO_LOG"
if [[ "$1" == pnpm && "$2" == --version ]]; then
  if [[ "${COREPACK_EXIT:-0}" != 0 ]]; then exit "$COREPACK_EXIT"; fi
  printf '%s\\n' "$FAKE_PNPM_VERSION"
  exit 0
fi
if [[ "$1" == pnpm && "$2" == install && "$3" == --frozen-lockfile ]]; then exit 0; fi
exit 93
""",
        encoding="utf-8",
    )
    fake_uv = fake_bin / "uv"
    fake_uv.write_text(
        "#!/usr/bin/env bash\nset -euo pipefail\nprintf 'uv %s\\n' \"$*\" >> \"$DEMO_LOG\"\n",
        encoding="utf-8",
    )
    for executable in (
        fake_corepack,
        fake_uv,
        repo / ".venv/bin/uvicorn",
        repo / "apps/web/node_modules/.bin/vite",
    ):
        if executable in (fake_corepack, fake_uv):
            continue
        executable.write_text("#!/usr/bin/env bash\nsleep 0.1\n", encoding="utf-8")
    for executable in (fake_corepack, fake_uv, repo / ".venv/bin/uvicorn", repo / "apps/web/node_modules/.bin/vite"):
        executable.chmod(0o755)
    return repo / "scripts/demo.sh", fake_bin


def _run_demo(
    script: Path,
    fake_bin: Path,
    tmp_path: Path,
    *,
    version: str,
    corepack_exit: int = 0,
) -> tuple[subprocess.CompletedProcess[str], list[str]]:
    log_path = tmp_path / "calls.log"
    environment = {
        **os.environ,
        "PATH": f"{fake_bin}:{os.environ['PATH']}",
        "DEMO_LOG": str(log_path),
        "FAKE_PNPM_VERSION": version,
        "COREPACK_EXIT": str(corepack_exit),
    }
    result = subprocess.run(
        ["bash", str(script)],
        check=False,
        capture_output=True,
        text=True,
        env=environment,
        timeout=10,
    )
    calls = log_path.read_text(encoding="utf-8").splitlines() if log_path.exists() else []
    return result, calls


def test_demo_rejects_mismatched_pnpm_before_syncing(tmp_path: Path) -> None:
    script, fake_bin = _make_demo_fixture(tmp_path)

    result, calls = _run_demo(script, fake_bin, tmp_path, version="11.25.0")

    assert result.returncode == 1
    assert "This demo requires pnpm 12.21.0; resolved pnpm 11.25.0." in result.stderr
    assert calls == ["corepack pnpm --version"]


def test_demo_uses_manifest_pinned_pnpm_for_frozen_install(tmp_path: Path) -> None:
    script, fake_bin = _make_demo_fixture(tmp_path)

    result, calls = _run_demo(script, fake_bin, tmp_path, version="12.21.0")

    assert result.returncode == 0, result.stderr
    assert "corepack pnpm --version" in calls
    assert "uv sync --locked --all-extras" in calls
    assert "corepack pnpm install --frozen-lockfile" in calls


def test_demo_reports_corepack_activation_failure_before_syncing(tmp_path: Path) -> None:
    script, fake_bin = _make_demo_fixture(tmp_path)

    result, calls = _run_demo(
        script,
        fake_bin,
        tmp_path,
        version="12.21.0",
        corepack_exit=1,
    )

    assert result.returncode == 1
    assert "Could not activate the pinned pnpm 12.21.0." in result.stderr
    assert calls == ["corepack pnpm --version"]
