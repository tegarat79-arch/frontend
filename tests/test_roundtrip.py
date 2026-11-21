from __future__ import annotations

import json
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from bridge.audit import read_audit
from bridge.config import Config
from bridge.github_client import GitHubClient, poll_device_token, start_device_flow
from bridge.tasks import TaskRunner

from .fakes import FakeTransport

EXAMPLE = Path(__file__).resolve().parents[1] / "examples" / "task_diagnostic.json"
TASK_ID = "example-diagnostic-001"


class RoundTripTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.env = patch.dict(os.environ, {"LOCAL_BRIDGE_HOME": self.tmp.name})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.project = Path(self.tmp.name) / "project"
        self.project.mkdir()
        self.config = Config(
            project_dir=str(self.project),
            owner="alice",
            repo="frontend",
            project_id="local-game",
            authorized_logins=["alice"],
            tasks_branch="",
            results_branch="bridge-results",
        )
        self.transport = FakeTransport()
        self.client = GitHubClient("ghp_" + "b" * 40, transport=self.transport)
        self.transport.put_file(
            "", f"bridge/inbox/{TASK_ID}.json", EXAMPLE.read_text(encoding="utf-8")
        )

    def test_github_to_bridge_to_github_round_trip(self) -> None:
        summaries = TaskRunner(self.config, self.client).poll_once()
        self.assertEqual(summaries, [{"task_id": TASK_ID, "status": "completed", "error": ""}])
        raw = self.transport.read_file(
            "bridge-results", f"bridge/results/{TASK_ID}.json"
        )
        self.assertIsNotNone(raw)
        result = json.loads(raw)
        self.assertEqual(result["status"], "completed")
        self.assertEqual(result["nonce"], "roundtrip-abc-123")
        self.assertEqual(result["author"], "alice")
        self.assertTrue(result["checks"])
        status = json.loads(
            self.transport.read_file("bridge-results", f"bridge/status/{TASK_ID}.json")
        )
        self.assertEqual(status["status"], "running")
        self.assertTrue(any(e["event"] == "task_finished" for e in read_audit()))

    def test_unauthorized_commit_author_is_rejected(self) -> None:
        self.transport.put_file(
            "", f"bridge/inbox/{TASK_ID}.json", EXAMPLE.read_text(encoding="utf-8"),
            author="mallory",
        )
        summaries = TaskRunner(self.config, self.client).poll_once()
        self.assertEqual(summaries[0]["status"], "rejected")
        result = json.loads(
            self.transport.read_file("bridge-results", f"bridge/results/{TASK_ID}.json")
        )
        self.assertEqual(result["status"], "rejected")
        self.assertIn("not allowlisted", result["error"])
        self.assertIsNone(
            self.transport.read_file("bridge-results", f"bridge/status/{TASK_ID}.json")
        )

    def test_task_is_not_run_twice(self) -> None:
        runner = TaskRunner(self.config, self.client)
        self.assertEqual(runner.poll_once()[0]["status"], "completed")
        puts_before = [c for c in self.transport.calls if c["method"] == "PUT"]
        self.assertEqual(runner.poll_once()[0]["status"], "skipped")
        puts_after = [c for c in self.transport.calls if c["method"] == "PUT"]
        self.assertEqual(len(puts_before), len(puts_after))

    def test_device_flow_pending_then_success(self) -> None:
        flow = start_device_flow("client_id_123456", transport=self.transport)
        self.assertEqual(flow["user_code"], "ABCD-1234")
        self.transport.device_state = "pending"
        self.assertEqual(
            poll_device_token("client_id_123456", flow["device_code"], self.transport)["error"],
            "authorization_pending",
        )
        self.transport.device_state = "success"
        token = poll_device_token(
            "client_id_123456", flow["device_code"], self.transport
        )["access_token"]
        self.assertTrue(token.startswith("ghp_"))


if __name__ == "__main__":
    unittest.main()
