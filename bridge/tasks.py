"""Poll GitHub for authorized tasks, execute them safely and report results."""

from __future__ import annotations

import json

from .audit import append_audit
from .config import Config
from .executor import ExecutionManager
from .github_client import GitHubClient, GitHubError
from .protocol import ProtocolError, Task, build_result, rejection_result

INBOX_PREFIX = "bridge/inbox"
DEFAULT_RESULT_PREFIX = "bridge/results"


class TaskRunner:
    def __init__(
        self,
        config: Config,
        client: GitHubClient,
        executor: ExecutionManager | None = None,
    ) -> None:
        self.config = config
        self.client = client
        self.executor = executor or ExecutionManager(config.project_dir)

    def _result_path(self, task_id: str) -> str:
        return f"{DEFAULT_RESULT_PREFIX}/{task_id}.json"

    def _status_path(self, task_id: str) -> str:
        return f"bridge/status/{task_id}.json"

    def _write(self, path: str, result: dict, task_id: str) -> None:
        content = json.dumps(result, indent=2, sort_keys=True) + "\n"
        self.client.upsert_file(
            self.config.owner,
            self.config.repo,
            path,
            self.config.results_branch,
            content,
            f"bridge: {task_id} -> {result['status']}",
        )
        append_audit(
            "result_reported",
            task_id=task_id,
            status=result["status"],
            path=path,
            branch=self.config.results_branch,
        )

    def _report_rejection(self, task_id: str, reasons: list[str], author: str = "") -> dict:
        result = rejection_result(task_id, reasons, author=author)
        self._write(self._result_path(task_id), result, task_id)
        append_audit("task_rejected", task_id=task_id, reasons=reasons, author=author)
        return result

    def _authorize(self, task_path: str) -> tuple[bool, str, dict]:
        author = self.client.get_path_author(
            self.config.owner, self.config.repo, task_path, self.config.tasks_branch
        )
        login = author.get("login", "")
        if login not in self.config.authorized_logins:
            return False, f"commit author {login or 'unknown'} is not allowlisted", author
        if self.config.require_verified_commits and not author.get("verified"):
            return False, "commit signature is not verified", author
        return True, "", author

    def process(self, task_id: str, task_path: str = "") -> dict | None:
        task_path = task_path or f"{INBOX_PREFIX}/{task_id}.json"
        append_audit("task_discovered", task_id=task_id, path=task_path)

        # Idempotence: never re-run a task that already has a final result.
        try:
            existing = self.client.get_file(
                self.config.owner,
                self.config.repo,
                self._result_path(task_id),
                self.config.results_branch,
            )
            if existing:
                append_audit("task_skipped", task_id=task_id, reason="result already exists")
                return None
        except GitHubError as exc:
            if exc.status != 404:
                raise

        authorized, reason, author = self._authorize(task_path)
        if not authorized:
            return self._report_rejection(task_id, [reason], author.get("login", ""))

        try:
            remote = self.client.get_file(
                self.config.owner, self.config.repo, task_path, self.config.tasks_branch
            )
            data = json.loads(remote["content"])
            task = Task.from_dict(data, self.config)
        except (GitHubError, json.JSONDecodeError, ProtocolError) as exc:
            reason = str(exc)
            append_audit("task_invalid", task_id=task_id, reason=reason)
            return self._report_rejection(task_id, [reason], author.get("login", ""))

        if task.task_id != task_id:
            reason = "task_id must match the inbox filename"
            append_audit("task_invalid", task_id=task_id, reason=reason)
            return self._report_rejection(task_id, [reason], author.get("login", ""))

        result_path = task.result_path()
        if (
            not result_path.startswith("bridge/")
            or ".." in result_path
            or "\\" in result_path
            or not result_path.endswith(f"/{task_id}.json")
        ):
            reason = "unsafe reporting path"
            append_audit("task_invalid", task_id=task_id, reason=reason)
            return self._report_rejection(task_id, [reason], author.get("login", ""))

        self._write(
            self._status_path(task_id),
            build_result(
                task.task_id,
                "accepted",
                project_id=task.project_id,
                operation=task.operation,
                author=author.get("login", ""),
                logs=["Task accepted after schema and authorization checks."],
            ),
            task_id,
        )
        self._write(
            self._status_path(task_id),
            build_result(
                task.task_id,
                "running",
                project_id=task.project_id,
                operation=task.operation,
                author=author.get("login", ""),
                logs=["Safe execution started."],
            ),
            task_id,
        )
        append_audit("task_accepted", task_id=task_id, operation=task.operation,
                     author=author.get("login", ""))

        result = self.executor.execute(task)
        result["author"] = author.get("login", "")
        self._write(result_path, result, task_id)
        append_audit(
            "task_finished",
            task_id=task_id,
            status=result["status"],
            operation=task.operation,
        )
        return result

    def poll_once(self) -> list[dict]:
        problems = self.config.validate(require_full=False)
        if not self.config.owner or not self.config.repo:
            problems.append("owner and repo are required for polling")
        if problems:
            raise ValueError("incomplete configuration: " + "; ".join(problems))
        entries = self.client.list_directory(
            self.config.owner, self.config.repo, INBOX_PREFIX, self.config.tasks_branch
        )
        summaries: list[dict] = []
        for entry in sorted(entries, key=lambda e: str(e.get("name", ""))):
            name = str(entry.get("name", ""))
            if entry.get("type") != "file" or not name.endswith(".json"):
                continue
            task_id = name[:-5]
            try:
                result = self.process(task_id, entry.get("path", f"{INBOX_PREFIX}/{name}"))
            except GitHubError as exc:
                append_audit("task_error", task_id=task_id, reason=str(exc))
                summaries.append({"task_id": task_id, "status": "error", "error": str(exc)})
                continue
            summaries.append(
                {
                    "task_id": task_id,
                    "status": result["status"] if result else "skipped",
                    "error": result.get("error", "") if result else "",
                }
            )
        append_audit("poll_complete", tasks=len(summaries))
        return summaries
