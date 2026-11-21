from __future__ import annotations

import contextlib
import io
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from bridge.cli import main
from bridge.config import Config, save_config


class CliTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.env = patch.dict(
            os.environ,
            {"LOCAL_BRIDGE_HOME": self.tmp.name, "LOCAL_BRIDGE_GITHUB_TOKEN": "ghp_" + "e" * 40},
        )
        self.env.start()
        self.addCleanup(self.env.stop)

    def test_version_command(self) -> None:
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(["version"])
        self.assertEqual(code, 0)
        self.assertIn("local-bridge 0.1.0", output.getvalue())

    def test_diagnostics_without_github(self) -> None:
        project = Path(self.tmp.name) / "project"
        project.mkdir()
        save_config(
            Config(
                project_dir=str(project),
                owner="alice",
                repo="frontend",
                client_id="client_id_123456",
            )
        )
        output = io.StringIO()
        with contextlib.redirect_stdout(output):
            code = main(["diagnostics", "--no-github"])
        self.assertEqual(code, 0)
        self.assertIn("Overall: OK", output.getvalue())


if __name__ == "__main__":
    unittest.main()
