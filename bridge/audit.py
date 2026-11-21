"""Redacted, append-only JSONL audit log."""

from __future__ import annotations

import json
import os
import re
import stat
from datetime import datetime, timezone
from pathlib import Path

from .config import audit_path, ensure_home

_SECRET_RE = re.compile(r"(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,})")


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def redact(value: object) -> object:
    if isinstance(value, str):
        text = _SECRET_RE.sub("[REDACTED]", value)
        env_token = os.environ.get("LOCAL_BRIDGE_GITHUB_TOKEN")
        if env_token:
            text = text.replace(env_token, "[REDACTED]")
        return text
    if isinstance(value, dict):
        return {str(k): redact(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [redact(v) for v in value]
    return value


def append_audit(event: str, **fields: object) -> dict:
    ensure_home()
    entry = {"timestamp": utc_now(), "event": event, **redact(fields)}
    line = json.dumps(entry, ensure_ascii=False, sort_keys=True)
    path = audit_path()
    with path.open("a", encoding="utf-8") as handle:
        handle.write(line + "\n")
    try:
        path.chmod(stat.S_IRUSR | stat.S_IWUSR)
    except OSError:
        pass
    return entry


def read_audit(limit: int = 100, path: Path | None = None) -> list[dict]:
    path = path or audit_path()
    if not path.exists():
        return []
    lines = path.read_text(encoding="utf-8", errors="replace").splitlines()
    out: list[dict] = []
    for line in lines[-limit:]:
        try:
            out.append(json.loads(line))
        except json.JSONDecodeError:
            continue
    return out
