from __future__ import annotations

import copy
import json
import unittest
from pathlib import Path

from bridge.config import Config
from bridge.protocol import ProtocolError, Task, build_result, rejection_result

EXAMPLE = Path(__file__).resolve().parents[1] / "examples" / "task_diagnostic.json"


def config() -> Config:
    return Config(
        project_dir=str(Path(__file__).resolve().parents[1]),
        project_id="local-game",
        owner="alice",
        repo="frontend",
        authorized_logins=["alice"],
        results_branch="bridge-results",
    )


class ProtocolTests(unittest.TestCase):
    def setUp(self) -> None:
        self.data = json.loads(EXAMPLE.read_text(encoding="utf-8"))

    def test_valid_example(self) -> None:
        task = Task.from_dict(self.data, config())
        self.assertEqual(task.task_id, "example-diagnostic-001")
        self.assertEqual(task.result_path(), "bridge/results/example-diagnostic-001.json")
        self.assertEqual(task.status_path(), "bridge/status/example-diagnostic-001.json")

    def test_rejects_unknown_field(self) -> None:
        data = copy.deepcopy(self.data)
        data["shell_command"] = "rm -rf /"
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())

    def test_rejects_destructive_or_network_permission(self) -> None:
        for key in ("destructive", "network"):
            data = copy.deepcopy(self.data)
            data["permissions"][key] = True
            with self.subTest(key=key), self.assertRaises(ProtocolError):
                Task.from_dict(data, config())

    def test_rejects_wrong_project_and_unallowlisted_operation(self) -> None:
        data = copy.deepcopy(self.data)
        data["project_id"] = "other-project"
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())
        data = copy.deepcopy(self.data)
        data["operation"] = "shell.exec"
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())

    def test_rejects_unsafe_reporting_path(self) -> None:
        data = copy.deepcopy(self.data)
        data["reporting"]["path_prefix"] = "../../etc"
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())

    def test_rejects_bad_timeout_and_payload(self) -> None:
        data = copy.deepcopy(self.data)
        data["timeout_seconds"] = True
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())
        data = copy.deepcopy(self.data)
        data["payload"] = {"command": "whoami"}
        with self.assertRaises(ProtocolError):
            Task.from_dict(data, config())

    def test_results_use_allowed_statuses(self) -> None:
        result = build_result("t-123", "completed")
        self.assertEqual(result["status"], "completed")
        rejection = rejection_result("t-123", ["bad"], author="alice")
        self.assertEqual(rejection["status"], "rejected")
        with self.assertRaises(ProtocolError):
            build_result("t-123", "sudo")


if __name__ == "__main__":
    unittest.main()
