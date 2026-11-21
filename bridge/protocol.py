"""Strict task/result protocol shared by the runner and future adapters."""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime

from .audit import utc_now
from .config import Config

SCHEMA_VERSION = 1
SUPPORTED_OPERATIONS = frozenset({"diagnostic.ping"})
ALL_STATUSES = frozenset(
    {"pending", "accepted", "running", "completed", "failed", "rejected"}
)
_TASK_ID_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9_.-]{2,63}$")
_NONCE_RE = re.compile(r"^[A-Za-z0-9_-]{1,64}$")
_PATH_PREFIX_RE = re.compile(r"^bridge/[A-Za-z0-9_/-]{1,80}$")

_REQUIRED_KEYS = frozenset(
    {
        "schema_version",
        "task_id",
        "project_id",
        "operation",
        "target",
        "permissions",
        "timeout_seconds",
        "reporting",
        "created_at",
    }
)
_ALLOWED_KEYS = _REQUIRED_KEYS | {"payload"}


class ProtocolError(ValueError):
    """Raised when a task does not conform to policy."""


@dataclass(frozen=True)
class Task:
    task_id: str
    project_id: str
    operation: str
    target_environment: str
    permissions: dict
    timeout_seconds: int
    reporting_branch: str
    reporting_path_prefix: str
    payload: dict
    created_at: str
    schema_version: int = SCHEMA_VERSION

    @classmethod
    def from_dict(cls, data: object, config: Config) -> "Task":
        if not isinstance(data, dict):
            raise ProtocolError("task must be a JSON object")
        keys = set(data)
        missing = _REQUIRED_KEYS - keys
        if missing:
            raise ProtocolError(f"missing fields: {', '.join(sorted(missing))}")
        unknown = keys - _ALLOWED_KEYS
        if unknown:
            raise ProtocolError(f"unknown fields are not allowed: {', '.join(sorted(unknown))}")

        if type(data["schema_version"]) is not int or data["schema_version"] != SCHEMA_VERSION:
            raise ProtocolError(f"schema_version must be {SCHEMA_VERSION}")

        task_id = data["task_id"]
        if not isinstance(task_id, str) or not _TASK_ID_RE.match(task_id):
            raise ProtocolError("task_id must be 3-64 safe characters")

        if data["project_id"] != config.project_id:
            raise ProtocolError("project_id does not match local configuration")

        operation = data["operation"]
        if not isinstance(operation, str) or operation not in SUPPORTED_OPERATIONS:
            raise ProtocolError("operation is not implemented by this bridge")
        if operation not in config.allowlisted_operations:
            raise ProtocolError("operation is not allowlisted locally")

        target = data["target"]
        if not isinstance(target, dict) or set(target) != {"environment"}:
            raise ProtocolError("target must contain only 'environment'")
        environment = target["environment"]
        if environment != "local":
            raise ProtocolError("target.environment must be 'local'")

        permissions = data["permissions"]
        if not isinstance(permissions, dict) or set(permissions) != {
            "destructive",
            "network",
            "operations",
        }:
            raise ProtocolError("permissions must contain destructive/network/operations")
        if permissions["destructive"] is not False or permissions["network"] is not False:
            raise ProtocolError("destructive and network permissions must be false")
        ops = permissions["operations"]
        if not isinstance(ops, list) or not all(isinstance(x, str) for x in ops):
            raise ProtocolError("permissions.operations must be a list of strings")
        if operation not in ops:
            raise ProtocolError("requested operation is not in permissions.operations")
        if any(op not in config.allowlisted_operations for op in ops):
            raise ProtocolError("permissions.operations contains a non-allowlisted operation")

        timeout = data["timeout_seconds"]
        if type(timeout) is not int or not 1 <= timeout <= 300:
            raise ProtocolError("timeout_seconds must be an integer between 1 and 300")

        reporting = data["reporting"]
        if not isinstance(reporting, dict) or set(reporting) != {"branch", "path_prefix"}:
            raise ProtocolError("reporting must contain only branch and path_prefix")
        if reporting["branch"] != config.results_branch:
            raise ProtocolError("reporting.branch does not match results_branch")
        prefix = reporting["path_prefix"]
        if not isinstance(prefix, str) or not _PATH_PREFIX_RE.match(prefix) or ".." in prefix:
            raise ProtocolError("reporting.path_prefix is not a safe repository path")

        created_at = data["created_at"]
        if not isinstance(created_at, str):
            raise ProtocolError("created_at must be an ISO-8601 string")
        try:
            datetime.fromisoformat(created_at.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ProtocolError("created_at is not a valid ISO-8601 timestamp") from exc

        payload = data.get("payload", {})
        if not isinstance(payload, dict) or set(payload) - {"nonce", "message"}:
            raise ProtocolError("payload may only contain nonce and message")
        nonce = payload.get("nonce")
        if nonce is not None and (not isinstance(nonce, str) or not _NONCE_RE.match(nonce)):
            raise ProtocolError("payload.nonce must be 1-64 safe characters")
        message = payload.get("message")
        if message is not None and (
            not isinstance(message, str) or len(message) > 200 or "\x00" in message
        ):
            raise ProtocolError("payload.message must be a short string")

        return cls(
            task_id=task_id,
            project_id=data["project_id"],
            operation=operation,
            target_environment=environment,
            permissions=permissions,
            timeout_seconds=timeout,
            reporting_branch=reporting["branch"],
            reporting_path_prefix=prefix,
            payload=payload,
            created_at=created_at,
        )

    def result_path(self) -> str:
        return f"{self.reporting_path_prefix}/{self.task_id}.json"

    def status_path(self) -> str:
        return f"bridge/status/{self.task_id}.json"


def build_result(
    task_id: str,
    status: str,
    *,
    project_id: str = "",
    operation: str = "",
    nonce: str = "",
    checks: list[dict] | None = None,
    logs: list[str] | None = None,
    error: str = "",
    started_at: str = "",
    finished_at: str = "",
    author: str = "",
    meta: dict | None = None,
) -> dict:
    if status not in ALL_STATUSES:
        raise ProtocolError(f"invalid status: {status}")
    return {
        "schema_version": SCHEMA_VERSION,
        "task_id": task_id,
        "project_id": project_id,
        "operation": operation,
        "status": status,
        "nonce": nonce,
        "checks": checks or [],
        "logs": logs or [],
        "error": error,
        "started_at": started_at or utc_now(),
        "finished_at": finished_at or utc_now(),
        "author": author,
        "meta": meta or {},
    }


def rejection_result(task_id: str, reasons: list[str], author: str = "") -> dict:
    return build_result(
        task_id,
        "rejected",
        error="; ".join(reasons) or "task rejected by local policy",
        logs=["Task rejected before execution; no local operation was run."],
        author=author,
    )
