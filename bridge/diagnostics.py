"""Local, read-only diagnostic facts used by the safe test operation."""

from __future__ import annotations

import platform
import subprocess
import sys
from pathlib import Path

from . import __version__


def collect_local_facts(project_dir: str | Path) -> dict:
    """Gather non-sensitive facts without writing files or running repo code."""
    raw = Path(project_dir).expanduser()
    path = raw.resolve() if str(raw) else raw
    checks: list[dict] = []

    def check(name: str, ok: bool, detail: str, required: bool = True) -> None:
        checks.append(
            {"name": name, "ok": bool(ok), "detail": detail, "required": required}
        )

    check(
        "project_directory",
        bool(str(raw)) and path.is_dir(),
        str(path) if str(raw) else "not configured",
    )
    check(
        "python_version",
        sys.version_info >= (3, 10),
        platform.python_version(),
    )
    check(
        "bridge_package",
        (Path(__file__).resolve().parent / "__init__.py").is_file(),
        f"bridge {__version__}",
    )
    check(
        "platform",
        True,
        f"{platform.system()} {platform.machine()}",
        required=False,
    )

    git_available = False
    git_detail = "git executable not found"
    try:
        proc = subprocess.run(
            ["git", "--version"],
            capture_output=True,
            text=True,
            timeout=5,
            shell=False,
            cwd=str(path) if path.is_dir() else None,
            check=False,
        )
        git_available = proc.returncode == 0
        git_detail = (
            proc.stdout.strip() if git_available else (proc.stderr.strip() or "git failed")
        )
    except (OSError, subprocess.SubprocessError) as exc:
        git_detail = str(exc)
    check("git", git_available, git_detail)

    return {
        "ok": all(c["ok"] for c in checks if c["required"]),
        "checks": checks,
        "summary": {
            "bridge_version": __version__,
            "python": platform.python_version(),
            "platform": platform.system(),
            "machine": platform.machine(),
            "project_dir": str(path) if str(raw) else "",
        },
    }
