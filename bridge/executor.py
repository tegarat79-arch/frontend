"""Execution manager with an explicit adapter registry.

Only the diagnostic adapter is implemented. Seluki/Godot/Blender are future
adapters, not implicit capabilities of this bridge.
"""

from __future__ import annotations

import time
from concurrent.futures import Future, ThreadPoolExecutor, TimeoutError as FutureTimeout

from . import __version__
from .audit import utc_now
from .diagnostics import collect_local_facts
from .protocol import Task, build_result


class ExecutionManager:
    def __init__(self, project_dir: str, supported: set[str] | None = None) -> None:
        self.project_dir = project_dir
        self.supported = {"diagnostic.ping"} if supported is None else set(supported)

    def supports(self, operation: str) -> bool:
        return operation in self.supported

    def execute(self, task: Task) -> dict:
        started = utc_now()
        if not self.supports(task.operation):
            return build_result(
                task.task_id,
                "failed",
                project_id=task.project_id,
                operation=task.operation,
                nonce=task.payload.get("nonce", ""),
                error=f"no adapter registered for {task.operation}",
                started_at=started,
                meta={"bridge_version": __version__},
            )

        executor: ThreadPoolExecutor | None = None
        future: Future | None = None
        started_clock = time.monotonic()
        try:
            executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="bridge-exec")
            future = executor.submit(collect_local_facts, self.project_dir)
            facts = future.result(timeout=task.timeout_seconds)
            checks = facts["checks"]
            logs = [
                "Safe diagnostic started. No repository code was executed.",
                *[
                    f"{c['name']}: {'OK' if c['ok'] else 'FAIL'} — {c['detail']}"
                    for c in checks
                ],
                "Safe diagnostic finished. No files were modified.",
            ]
            status = "completed" if facts["ok"] else "failed"
            return build_result(
                task.task_id,
                status,
                project_id=task.project_id,
                operation=task.operation,
                nonce=task.payload.get("nonce", ""),
                checks=checks,
                logs=logs,
                error="" if facts["ok"] else "one or more required diagnostic checks failed",
                started_at=started,
                finished_at=utc_now(),
                meta={
                    "bridge_version": __version__,
                    "duration_seconds": round(time.monotonic() - started_clock, 3),
                    "summary": facts["summary"],
                },
            )
        except FutureTimeout:
            if future is not None:
                future.cancel()
            return build_result(
                task.task_id,
                "failed",
                project_id=task.project_id,
                operation=task.operation,
                nonce=task.payload.get("nonce", ""),
                error=f"execution exceeded timeout of {task.timeout_seconds}s",
                started_at=started,
                meta={"bridge_version": __version__},
            )
        except Exception as exc:  # keep the runner alive and report failure
            return build_result(
                task.task_id,
                "failed",
                project_id=task.project_id,
                operation=task.operation,
                nonce=task.payload.get("nonce", ""),
                error=f"diagnostic error: {type(exc).__name__}",
                started_at=started,
                meta={"bridge_version": __version__},
            )
        finally:
            if executor is not None:
                executor.shutdown(wait=False, cancel_futures=True)
