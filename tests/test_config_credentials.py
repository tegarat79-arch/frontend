from __future__ import annotations

import os
import stat
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from bridge.config import Config, config_path, load_config, save_config
from bridge.credentials import (
    ENV_TOKEN,
    CredentialError,
    EnvironmentSecretStore,
    KeyringSecretStore,
    MemorySecretStore,
    account_key,
    get_token,
    save_token,
)


class ConfigTests(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.env = patch.dict(os.environ, {"LOCAL_BRIDGE_HOME": self.tmp.name})
        self.env.start()
        self.addCleanup(self.env.stop)

    def test_config_write_is_private_and_contains_no_secrets(self) -> None:
        cfg = Config(project_dir=self.tmp.name, owner="alice", repo="frontend",
                     client_id="client_id_123456", authorized_logins=["alice"])
        path = save_config(cfg)
        self.assertEqual(path, config_path())
        self.assertEqual(stat.S_IMODE(path.stat().st_mode), 0o600)
        text = path.read_text(encoding="utf-8")
        self.assertNotIn("token", text.lower())
        self.assertEqual(load_config(), cfg)

    def test_invalid_config_is_rejected(self) -> None:
        cfg = Config(project_dir=self.tmp.name, results_branch="")
        with self.assertRaises(Exception):
            save_config(cfg)


class CredentialTests(unittest.TestCase):
    def test_memory_store_round_trip(self) -> None:
        store = MemorySecretStore()
        save_token(store, "cid", "ghp_" + "c" * 40)
        self.assertEqual(get_token(store, "cid", allow_env=False), "ghp_" + "c" * 40)
        store.delete(account_key("cid"))
        self.assertIsNone(get_token(store, "cid", allow_env=False))

    def test_invalid_token_is_not_stored(self) -> None:
        with self.assertRaises(CredentialError):
            save_token(MemorySecretStore(), "cid", "short")

    def test_env_override_is_ephemeral(self) -> None:
        with patch.dict(os.environ, {ENV_TOKEN: "ghp_" + "d" * 40}):
            self.assertEqual(get_token(MemorySecretStore(), "cid"), "ghp_" + "d" * 40)
            with self.assertRaises(CredentialError):
                save_token(EnvironmentSecretStore(), "cid", "ghp_" + "d" * 40)

    def test_missing_keyring_fails_closed(self) -> None:
        with patch.dict("sys.modules", {"keyring": None}):
            with self.assertRaises(CredentialError):
                KeyringSecretStore().get("key")


if __name__ == "__main__":
    unittest.main()
