"""Credential handling: OS keyring first, ephemeral environment override."""

from __future__ import annotations

import os
from typing import Protocol

SERVICE_NAME = "local-execution-bridge"
ENV_TOKEN = "LOCAL_BRIDGE_GITHUB_TOKEN"


class CredentialError(RuntimeError):
    """Raised when a credential cannot be stored or retrieved safely."""


class SecretStore(Protocol):
    def get(self, key: str) -> str | None: ...

    def set(self, key: str, value: str) -> None: ...

    def delete(self, key: str) -> None: ...


class KeyringSecretStore:
    """Uses the platform keychain. Fails closed if no backend is available."""

    def __init__(self, service: str = SERVICE_NAME) -> None:
        self.service = service

    def _keyring(self):
        try:
            import keyring  # type: ignore
        except ImportError as exc:
            raise CredentialError(
                "keyring is not installed; run `pip install -r requirements.txt`"
            ) from exc
        if keyring is None:
            raise CredentialError(
                "keyring is not installed; run `pip install -r requirements.txt`"
            )
        return keyring

    def get(self, key: str) -> str | None:
        return self._keyring().get_password(self.service, key)

    def set(self, key: str, value: str) -> None:
        try:
            self._keyring().set_password(self.service, key, value)
        except Exception as exc:  # keyring backends raise a variety of errors
            raise CredentialError(f"could not store token in OS keyring: {exc}") from exc

    def delete(self, key: str) -> None:
        try:
            self._keyring().delete_password(self.service, key)
        except Exception:
            pass


class MemorySecretStore:
    """In-memory store for tests only."""

    def __init__(self, initial: dict[str, str] | None = None) -> None:
        self._values = dict(initial or {})

    def get(self, key: str) -> str | None:
        return self._values.get(key)

    def set(self, key: str, value: str) -> None:
        self._values[key] = value

    def delete(self, key: str) -> None:
        self._values.pop(key, None)


class EnvironmentSecretStore:
    """Read-only ephemeral override; never persists anything to disk."""

    def get(self, key: str) -> str | None:
        return os.environ.get(ENV_TOKEN) or None

    def set(self, key: str, value: str) -> None:
        raise CredentialError(f"{ENV_TOKEN} cannot be written by the bridge")

    def delete(self, key: str) -> None:
        raise CredentialError(f"{ENV_TOKEN} cannot be deleted by the bridge")


def account_key(client_id: str = "") -> str:
    return f"github:{client_id or 'default'}"


def get_token(
    store: SecretStore, client_id: str = "", allow_env: bool = True
) -> str | None:
    token = store.get(account_key(client_id))
    if token:
        return token
    if allow_env:
        return os.environ.get(ENV_TOKEN) or None
    return None


def get_available_token(
    client_id: str = "", store: SecretStore | None = None, allow_env: bool = True
) -> str | None:
    """Get a token, tolerating a missing/unavailable keyring backend.

    Saving still fails closed; this only allows the documented ephemeral
    environment override when the keyring cannot be read.
    """
    try:
        token = (store or KeyringSecretStore()).get(account_key(client_id))
    except CredentialError:
        token = None
    if token:
        return token
    return os.environ.get(ENV_TOKEN) or None if allow_env else None


def save_token(store: SecretStore, client_id: str, token: str) -> None:
    if not isinstance(token, str) or len(token) < 10 or any(c.isspace() for c in token):
        raise CredentialError("invalid GitHub token")
    store.set(account_key(client_id), token)
