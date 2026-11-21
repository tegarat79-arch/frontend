"""Offline fake GitHub transport used by the test suite."""

from __future__ import annotations

import base64
import json
import re
from urllib.parse import parse_qs, unquote, urlparse


class FakeTransport:
    def __init__(self, current_user: str = "alice") -> None:
        self.current_user = current_user
        self.files: dict[tuple[str, str], dict] = {}
        self.calls: list[dict] = []
        self._counter = 0
        self.device_state = "success"
        self.committer = "alice"

    def put_file(self, branch: str, path: str, content: str, author: str = "alice") -> None:
        self._counter += 1
        self.files[(branch, path)] = {
            "content": content,
            "sha": f"sha-{self._counter}",
            "author": author,
        }

    def read_file(self, branch: str, path: str) -> str | None:
        entry = self.files.get((branch, path))
        return entry["content"] if entry else None

    def request(self, method, url, headers, body, timeout):
        self.calls.append({"method": method, "url": url, "body": body})
        parsed = urlparse(url)
        path = unquote(parsed.path)
        query = parse_qs(parsed.query)

        if path == "/user":
            return 200, {"login": self.current_user}
        if path == "/user/repos":
            return 200, [
                {"full_name": "alice/frontend", "default_branch": "main"},
                {"full_name": "alice/private", "default_branch": "main"},
            ]
        if re.fullmatch(r"/repos/[^/]+/[^/]+", path):
            return 200, {"full_name": "alice/frontend", "default_branch": "main"}
        if path.endswith("/login/device/code"):
            return 200, {
                "device_code": "device-123",
                "user_code": "ABCD-1234",
                "verification_uri": "https://github.com/login/device",
                "expires_in": 600,
                "interval": 5,
            }
        if path.endswith("/login/oauth/access_token"):
            if self.device_state == "pending":
                return 200, {"error": "authorization_pending"}
            if self.device_state == "denied":
                return 200, {"error": "access_denied"}
            return 200, {"access_token": "ghp_" + "a" * 40, "token_type": "bearer"}

        contents = re.match(r"^/repos/[^/]+/[^/]+/contents/(.+)$", path)
        if contents:
            repo_path = contents.group(1)
            branch = (body or {}).get("branch") or query.get("ref", [""])[0]
            key = (branch, repo_path)
            if method == "GET":
                entry = self.files.get(key)
                if not entry:
                    prefix = repo_path.rstrip("/") + "/"
                    children = []
                    for (file_branch, file_path), child in self.files.items():
                        remainder = file_path[len(prefix):] if file_branch == branch and file_path.startswith(prefix) else ""
                        if remainder and "/" not in remainder:
                            children.append(
                                {
                                    "name": remainder,
                                    "path": file_path,
                                    "type": "file",
                                    "sha": child["sha"],
                                }
                            )
                    if children:
                        return 200, children
                    return 404, {"message": "Not Found"}
                return 200, {
                    "type": "file",
                    "encoding": "base64",
                    "sha": entry["sha"],
                    "path": repo_path,
                    "content": base64.b64encode(entry["content"].encode()).decode(),
                }
            if method == "PUT":
                content = base64.b64decode(body["content"]).decode("utf-8")
                self.put_file(branch, repo_path, content, author=self.committer)
                return 200, {"commit": {"sha": f"commit-{self._counter}"}}
            return 405, {"message": "method not allowed"}

        if re.fullmatch(r"/repos/[^/]+/[^/]+/commits", path) and method == "GET":
            target = query.get("path", [""])[0]
            branch = query.get("sha", [""])[0]
            for (file_branch, file_path), entry in self.files.items():
                if file_path == target and (not branch or file_branch == branch):
                    return 200, [
                        {
                            "sha": entry["sha"],
                            "author": {"login": entry["author"]},
                            "commit": {"verification": {"verified": True}},
                        }
                    ]
            return 200, []

        if "token" in json.dumps(headers).lower():
            raise AssertionError("token leaked into a device-flow request")
        return 404, {"message": "Not Found"}
