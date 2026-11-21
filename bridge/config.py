"""Non-secret configuration for the Local Execution Bridge.

The config file is deliberately limited to settings: credentials live in the
OS keyring (see ``bridge.credentials``).
"""

from __future__ import annotations

import json
import os
import re
import stat
import tempfile
from dataclasses import asdict, dataclass, field, fields
from pathlib import Path

APP_NAME = "local-execution-bridge"
CONFIG_VERSION = 1

_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]{1,100}$")
_CLIENT_ID_RE = re.compile(r"^[A-Za-z0-9_.-]{10,100}$")
_BRANCH_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_./-]{0,100}$")


class ConfigError(ValueError):
    """Raised for invalid configuration."""


def bridge_home() -> Path:
    override = os.environ.get("LOCAL_BRIDGE_HOME")
    path = Path(override).expanduser() if override else Path.home() / ".local-execution-bridge"
    return path


def ensure_home() -> Path:
    home = bridge_home()
    home.mkdir(parents=True, exist_ok=True, mode=0o700)
    try:
        home.chmod(0o700)
    except OSError:
        pass
    return home


def config_path() -> Path:
    return bridge_home() / "config.json"


def audit_path() -> Path:
    return bridge_home() / "audit.jsonl"


def log_path() -> Path:
    return bridge_home() / "bridge.log"


@dataclass
class Config:
    project_dir: str = ""
    github_api_url: str = "https://api.github.com"
    client_id: str = ""
    owner: str = ""
    repo: str = ""
    tasks_branch: str = ""  # empty means the repository's default branch
    results_branch: str = "bridge-results"
    project_id: str = "local-game"
    authorized_logins: list[str] = field(default_factory=list)
    allowlisted_operations: list[str] = field(default_factory=lambda: ["diagnostic.ping"])
    poll_seconds: int = 30
    require_verified_commits: bool = False
    config_version: int = CONFIG_VERSION

    def to_dict(self) -> dict:
        return asdict(self)

    def validate(self, require_full: bool = False) -> list[str]:
        """Return a list of human-readable problems; empty means valid."""
        errors: list[str] = []
        if self.config_version != CONFIG_VERSION:
            errors.append(f"unsupported config_version: {self.config_version}")

        if self.client_id and not _CLIENT_ID_RE.match(self.client_id):
            errors.append("client_id must be a GitHub OAuth App client ID")
        elif require_full and not self.client_id:
            errors.append("client_id is required")

        if self.owner and not _NAME_RE.match(self.owner):
            errors.append("owner must be a GitHub user or organization name")
        elif require_full and not self.owner:
            errors.append("owner is required")
        if self.repo and not _NAME_RE.match(self.repo):
            errors.append("repo must be a repository name")
        elif require_full and not self.repo:
            errors.append("repo is required")
        if not _NAME_RE.match(self.project_id or ""):
            errors.append("project_id must be a short identifier")

        if self.tasks_branch and not _BRANCH_RE.match(self.tasks_branch):
            errors.append("tasks_branch is not a valid branch name")
        if not _BRANCH_RE.match(self.results_branch or ""):
            errors.append("results_branch is not a valid branch name")
        if self.tasks_branch == self.results_branch and self.tasks_branch:
            errors.append("tasks_branch and results_branch must be different")

        if not isinstance(self.authorized_logins, list) or not all(
            isinstance(x, str) and _NAME_RE.match(x) for x in self.authorized_logins
        ):
            errors.append("authorized_logins must be a list of GitHub logins")
        elif require_full and not self.authorized_logins:
            errors.append("at least one authorized GitHub login is required")

        if not isinstance(self.allowlisted_operations, list) or not self.allowlisted_operations:
            errors.append("allowlisted_operations must be a non-empty list")
        elif any(not isinstance(x, str) for x in self.allowlisted_operations):
            errors.append("allowlisted_operations must contain only strings")
        elif "diagnostic.ping" not in self.allowlisted_operations:
            errors.append("diagnostic.ping must remain allowlisted")

        if type(self.poll_seconds) is not int or not 5 <= self.poll_seconds <= 3600:
            errors.append("poll_seconds must be an integer between 5 and 3600")
        if not isinstance(self.require_verified_commits, bool):
            errors.append("require_verified_commits must be a boolean")

        if self.project_dir:
            path = Path(self.project_dir).expanduser()
            if not path.is_dir():
                errors.append("project_dir does not exist or is not a directory")
        elif require_full:
            errors.append("project_dir is required")

        if self.github_api_url.rstrip("/") != "https://api.github.com":
            errors.append("github_api_url must be https://api.github.com")
        return errors


def load_config(path: Path | None = None) -> Config:
    path = path or config_path()
    if not path.exists():
        return Config()
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError) as exc:
        raise ConfigError(f"cannot read config: {exc}") from exc
    if not isinstance(data, dict):
        raise ConfigError("config must be a JSON object")
    known = {f.name for f in fields(Config)}
    unknown = set(data) - known
    if unknown:
        raise ConfigError(f"unknown config keys: {', '.join(sorted(unknown))}")
    return Config(**data)


def save_config(config: Config, path: Path | None = None) -> Path:
    problems = config.validate(require_full=False)
    if problems:
        raise ConfigError("; ".join(problems))
    home = ensure_home()
    path = path or config_path()
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    fd, tmp_name = tempfile.mkstemp(prefix=".config-", dir=str(path.parent))
    tmp = Path(tmp_name)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as handle:
            json.dump(config.to_dict(), handle, indent=2, sort_keys=True)
            handle.write("\n")
            handle.flush()
            os.fsync(handle.fileno())
        tmp.chmod(stat.S_IRUSR | stat.S_IWUSR)
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            tmp.unlink()
    return path
