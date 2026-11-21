from __future__ import annotations

import json
import tempfile
import unittest
from pathlib import Path

from bridge.config import Config
from bridge.executor import ExecutionManager
from bridge.protocol import Task

EXAMPLE = Path(__file__).resolve().parents[1] / "examples" / "task_diagnostic.json"


class ExecutorTests(unittest.TestCase):
    def test_diagnostic_completes_without_writing_files(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            project = Path(tmp)
            before = set(project.iterdir())
            data = json.loads(EXAMPLE.read_text(encoding="utf-8"))
            cfg = Config(project_dir=str(project), project_id="local-game")
            task = Task.from_dict(data, cfg)
            result = ExecutionManager(str(project)).execute(task)
            self.assertEqual(result["status"], "completed")
            self.assertEqual(result["nonce"], "roundtrip-abc-123")
            names = {c["name"] for c in result["checks"]}
            self.assertTrue({"project_directory", "python_version", "git"} <= names)
            self.assertEqual(set(project.iterdir()), before)

    def test_missing_project_dir_fails_safely(self) -> None:
        data = json.loads(EXAMPLE.read_text(encoding="utf-8"))
        cfg = Config(project_dir="/definitely/missing/path", project_id="local-game")
        task = Task.from_dict(data, cfg)
        result = ExecutionManager(cfg.project_dir).execute(task)
        self.assertEqual(result["status"], "failed")
        self.assertTrue(any(c["name"] == "project_directory" and not c["ok"]
                            for c in result["checks"]))

    def test_unregistered_operation_is_not_executed(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            data = json.loads(EXAMPLE.read_text(encoding="utf-8"))
            cfg = Config(project_dir=tmp, project_id="local-game")
            task = Task.from_dict(data, cfg)
            result = ExecutionManager(tmp, supported=set()).execute(task)
            self.assertEqual(result["status"], "failed")
            self.assertIn("no adapter", result["error"])


if __name__ == "__main__":
    unittest.main()
