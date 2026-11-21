"""GitHub REST API client and OAuth device flow.

Only the endpoints needed for task polling and result reporting are used.
All network I/O is behind a small transport interface so tests can run offline.
"""

from __future__ import annotations

import base64
import json
import urllib.error
import urllib.parse
import urllib.request
from typing import Protocol

DEVICE_CODE_URL = "https://github.com/login/device/code"
DEVICE_TOKEN_URL = "https://github.com/login/oauth/access_token"
DEFAULT_SCOPES = "repo,read:user"


class GitHubError(RuntimeError):
    def __init__(self, message: str, status: int | None = None) -> None:
        super().__init__(message)
        self.status = status


class Transport(Protocol):
    def request(
        self,
        method: str,
        url: str,
        headers: dict[str, str],
        body: dict | None,
        timeout: int,
    ) -> tuple[int, dict]: ...


class UrllibTransport:
    """Minimal HTTPS transport using only the standard library."""

    def request(
        self,
        method: str,
        url: str,
        headers: dict[str, str],
        body: dict | None,
        timeout: int,
    ) -> tuple[int, dict]:
        data = json.dumps(body).encode("utf-8") if body is not None else None
        request = urllib.request.Request(url, data=data, headers=headers, method=method)
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                status = response.status
                raw = response.read()
        except urllib.error.HTTPError as exc:
            status = exc.code
            raw = exc.read()
        except urllib.error.URLError as exc:
            raise GitHubError(f"network error: {exc.reason}") from exc
        if not raw:
            return status, {}
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise GitHubError("GitHub returned a non-JSON response") from exc
        if not isinstance(payload, dict):
            payload = {"value": payload}
        return status, payload


class GitHubClient:
    def __init__(
        self,
        token: str,
        api_url: str = "https://api.github.com",
        transport: Transport | None = None,
        timeout: int = 20,
    ) -> None:
        if not token or not isinstance(token, str):
            raise GitHubError("a GitHub token is required")
        if not api_url.startswith("https://"):
            raise GitHubError("GitHub API URL must use https")
        self.api_url = api_url.rstrip("/")
        self.transport = transport or UrllibTransport()
        self.timeout = timeout
        self._headers = {
            "Accept": "application/vnd.github+json",
            "Authorization": f"Bearer {token}",
            "User-Agent": "local-execution-bridge/0.1",
            "X-GitHub-Api-Version": "2022-11-28",
        }

    def _request(
        self,
        method: str,
        path: str,
        params: dict | None = None,
        body: dict | None = None,
    ) -> dict:
        url = self.api_url + path
        if params:
            url += "?" + urllib.parse.urlencode(params)
        status, payload = self.transport.request(
            method, url, self._headers, body, self.timeout
        )
        if status < 200 or status >= 300:
            detail = payload.get("message") or payload.get("error") or "request failed"
            raise GitHubError(f"GitHub API {method} {path} failed ({status}): {detail}", status)
        return payload

    def current_user(self) -> str:
        return str(self._request("GET", "/user").get("login", ""))

    def get_repository(self, owner: str, repo: str) -> dict:
        return self._request("GET", f"/repos/{owner}/{repo}")

    def list_repositories(self) -> list[dict]:
        payload = self._request(
            "GET", "/user/repos", {"per_page": 100, "sort": "updated"}
        )
        if not isinstance(payload, list):  # pragma: no cover - defensive
            return []
        return payload

    def list_directory(
        self, owner: str, repo: str, path: str, branch: str = ""
    ) -> list[dict]:
        params = {"ref": branch} if branch else None
        try:
            payload = self._request(
                "GET", f"/repos/{owner}/{repo}/contents/{path}", params
            )
        except GitHubError as exc:
            if exc.status == 404:
                return []
            raise
        if not isinstance(payload, list):
            raise GitHubError(f"expected a directory at {path}")
        return payload

    def get_file(
        self, owner: str, repo: str, path: str, branch: str = ""
    ) -> dict:
        params = {"ref": branch} if branch else None
        payload = self._request(
            "GET", f"/repos/{owner}/{repo}/contents/{path}", params
        )
        if payload.get("type") != "file" or payload.get("encoding") != "base64":
            raise GitHubError(f"{path} is not a base64 file")
        content = base64.b64decode(payload.get("content", "")).decode("utf-8")
        return {"path": payload.get("path", path), "sha": payload.get("sha", ""), "content": content}

    def get_path_author(
        self, owner: str, repo: str, path: str, branch: str = ""
    ) -> dict:
        params: dict[str, str | int] = {"path": path, "per_page": 1}
        if branch:
            params["sha"] = branch
        payload = self._request("GET", f"/repos/{owner}/{repo}/commits", params)
        if not isinstance(payload, list) or not payload:
            return {}
        commit = payload[0]
        author = commit.get("author") or {}
        detail = commit.get("commit", {}).get("verification", {}) or {}
        return {
            "login": str(author.get("login", "")),
            "sha": str(commit.get("sha", "")),
            "verified": bool(detail.get("verified", False)),
        }

    def upsert_file(
        self,
        owner: str,
        repo: str,
        path: str,
        branch: str,
        content: str,
        message: str,
    ) -> str:
        encoded = base64.b64encode(content.encode("utf-8")).decode("ascii")
        params = {"ref": branch} if branch else None
        try:
            existing = self._request(
                "GET", f"/repos/{owner}/{repo}/contents/{path}", params
            )
            sha = existing.get("sha", "")
        except GitHubError as exc:
            if exc.status != 404:
                raise
            sha = ""
        body: dict[str, str] = {
            "message": message,
            "content": encoded,
            "branch": branch,
        }
        if sha:
            body["sha"] = sha
        payload = self._request("PUT", f"/repos/{owner}/{repo}/contents/{path}", body=body)
        return str(payload.get("commit", {}).get("sha", ""))


def _device_request(url: str, body: dict, transport: Transport, timeout: int) -> dict:
    headers = {
        "Accept": "application/json",
        "Content-Type": "application/json",
        "User-Agent": "local-execution-bridge/0.1",
    }
    status, payload = transport.request("POST", url, headers, body, timeout)
    if status < 200 or status >= 300:
        raise GitHubError(f"device authorization failed (HTTP {status})", status)
    return payload


def start_device_flow(
    client_id: str,
    transport: Transport | None = None,
    timeout: int = 15,
    scopes: str = DEFAULT_SCOPES,
) -> dict:
    """Return verification_uri, user_code, device_code and expiry information."""
    payload = _device_request(
        DEVICE_CODE_URL,
        {"client_id": client_id, "scope": scopes},
        transport or UrllibTransport(),
        timeout,
    )
    required = ("device_code", "user_code", "verification_uri", "expires_in")
    if any(key not in payload for key in required):
        raise GitHubError("device authorization response was incomplete")
    return payload


def poll_device_token(
    client_id: str,
    device_code: str,
    transport: Transport | None = None,
    timeout: int = 15,
) -> dict:
    """Return the token response. Caller handles authorization_pending/slow_down."""
    return _device_request(
        DEVICE_TOKEN_URL,
        {
            "client_id": client_id,
            "device_code": device_code,
            "grant_type": "urn:ietf:params:oauth:grant-type:device_code",
        },
        transport or UrllibTransport(),
        timeout,
    )
